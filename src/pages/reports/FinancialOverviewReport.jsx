import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import supabaseClient from '../../supabaseClient';
import { Bar } from 'react-chartjs-2';
import { Chart as ChartJS, BarElement, CategoryScale, LinearScale, Tooltip, Legend } from 'chart.js';
import { saveAs } from 'file-saver';

// Register Chart.js components
ChartJS.register(BarElement, CategoryScale, LinearScale, Tooltip, Legend);

// Toast Component
const Toast = ({ message, type, onClose }) => {
  useEffect(() => {
    const timer = setTimeout(onClose, 3000);
    return () => clearTimeout(timer);
  }, [onClose]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 50 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 50 }}
      className={`fixed bottom-4 right-4 p-4 rounded-lg shadow-lg text-white ${type === 'error' ? 'bg-red-500' : 'bg-green-500'}`}
    >
      {message}
    </motion.div>
  );
};

function FinancialOverviewReport() {
  const [runningCapital, setRunningCapital] = useState(0);
  const [cashInHand, setCashInHand] = useState(0);
  const [dailyRevenue, setDailyRevenue] = useState(0);
  const [dailyNetProfit, setDailyNetProfit] = useState(0);
  const [cashFlowTrend, setCashFlowTrend] = useState(null); // 'up', 'down', 'neutral'
  const [transactions, setTransactions] = useState([]);
  const [chartData, setChartData] = useState({ labels: [], datasets: [] });
  const [filterStartDate, setFilterStartDate] = useState('');
  const [filterEndDate, setFilterEndDate] = useState('');
  const [filterTransactionType, setFilterTransactionType] = useState('All');
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState(null);

  const showToast = (message, type) => {
    setToast({ message, type });
  };

  const fetchFinancialData = useCallback(async () => {
    setLoading(true);
    try {
      // Fetch cash flow data
      let cashFlowQuery = supabaseClient
        .from('cash_flow')
        .select('id, type, amount, item, quantity, created_at, category')
        .order('created_at', { ascending: false });

      // Apply transaction type filter
      if (filterTransactionType !== 'All') {
        if (filterTransactionType === 'Sales') {
          cashFlowQuery = cashFlowQuery.eq('type', 'income').is('category', null);
        } else if (filterTransactionType === 'Inflows') {
          cashFlowQuery = cashFlowQuery.eq('type', 'income').not('category', 'is', null);
        } else if (filterTransactionType === 'Expenses') {
          cashFlowQuery = cashFlowQuery.eq('type', 'expense');
        }
      }

      const { data: cashFlow, error: cashError } = await cashFlowQuery;
      if (cashError) {
        console.error('Error fetching cash flow:', cashError);
        showToast(`Failed to fetch cash flow: ${cashError.message}`, 'error');
        return;
      }

      // Fetch inventory for profit calculations
      const { data: inventory, error: invError } = await supabaseClient
        .from('fish_inventory')
        .select('fish_type, quantity, price_per_unit');
      if (invError) {
        console.error('Error fetching inventory:', invError);
        showToast(`Failed to fetch inventory: ${invError.message}`, 'error');
        return;
      }

      // Calculate financial metrics
      const today = new Date().toLocaleDateString('en-CA');
      const yesterday = new Date(new Date().setDate(new Date().getDate() - 1)).toLocaleDateString('en-CA');

      // Total income and expense
      const totalIncome = cashFlow
        .filter(txn => txn.type === 'income')
        .reduce((sum, txn) => sum + (txn.amount || 0), 0);
      const totalExpense = cashFlow
        .filter(txn => txn.type === 'expense')
        .reduce((sum, txn) => sum + (txn.amount || 0), 0);

      // Daily income and expense for today
      const dailyIncome = cashFlow
        .filter(txn => txn.type === 'income' && new Date(txn.created_at).toLocaleDateString('en-CA') === today)
        .reduce((sum, txn) => sum + (txn.amount || 0), 0);
      const dailyExpense = cashFlow
        .filter(txn => txn.type === 'expense' && new Date(txn.created_at).toLocaleDateString('en-CA') === today)
        .reduce((sum, txn) => sum + (txn.amount || 0), 0);

      // Yesterday's cash flow for trend
      const yesterdayIncome = cashFlow
        .filter(txn => txn.type === 'income' && new Date(txn.created_at).toLocaleDateString('en-CA') === yesterday)
        .reduce((sum, txn) => sum + (txn.amount || 0), 0);
      const yesterdayExpense = cashFlow
        .filter(txn => txn.type === 'expense' && new Date(txn.created_at).toLocaleDateString('en-CA') === yesterday)
        .reduce((sum, txn) => sum + (txn.amount || 0), 0);
      const todayCashFlow = dailyIncome - dailyExpense;
      const yesterdayCashFlow = yesterdayIncome - yesterdayExpense;
      const trend = todayCashFlow > yesterdayCashFlow ? 'up' : todayCashFlow < yesterdayCashFlow ? 'down' : 'neutral';

      // Total inventory value
      const totalInventoryValue = inventory.reduce((sum, item) => sum + (item.quantity || 0) * (item.price_per_unit || 0), 0);

      // Calculate daily net profit
      const dailySales = cashFlow.filter(txn => 
        txn.type === 'income' && 
        !txn.category && 
        new Date(txn.created_at).toLocaleDateString('en-CA') === today && 
        typeof txn.quantity === 'number' && 
        txn.quantity > 0
      );
      let totalSalesProfit = 0;
      const fishTypesSold = [...new Set(dailySales.map(txn => txn.item.replace(' Sale', '')))];
      for (const fishType of fishTypesSold) {
        const salesForFish = dailySales.filter(txn => txn.item.replace(' Sale', '') === fishType);
        const totalQuantitySold = salesForFish.reduce((sum, txn) => sum + (txn.quantity || 0), 0);
        const totalSaleAmount = salesForFish.reduce((sum, txn) => sum + (txn.amount || 0), 0);
        const inventoryItem = inventory.find(item => item.fish_type === fishType);
        if (!inventoryItem) {
          console.warn(`No inventory data for fish_type: ${fishType}`);
          showToast(`Missing inventory for ${fishType}, profit calculation incomplete`, 'error');
          continue;
        }
        const avgPurchasePrice = inventoryItem.price_per_unit || 0;
        const fishProfit = totalSaleAmount - (totalQuantitySold * avgPurchasePrice);
        totalSalesProfit += fishProfit;
      }
      const dailyNetProfit = totalSalesProfit - dailyExpense;

      setRunningCapital(totalIncome - totalExpense + totalInventoryValue);
      setCashInHand(totalIncome - totalExpense);
      setDailyRevenue(dailyIncome);
      setDailyNetProfit(dailyNetProfit);
      setCashFlowTrend(trend);
      setTransactions(cashFlow);

      // Prepare chart data for revenue vs. expenses
      const days = filterStartDate && filterEndDate ? getDaysBetweenDates(filterStartDate, filterEndDate) : getLast7Days();
      const revenueData = days.map(day => {
        const dailyTxns = cashFlow.filter(txn => 
          txn.type === 'income' && new Date(txn.created_at).toLocaleDateString('en-CA') === day
        );
        return dailyTxns.reduce((sum, txn) => sum + (txn.amount || 0), 0);
      });
      const expenseData = days.map(day => {
        const dailyTxns = cashFlow.filter(txn => 
          txn.type === 'expense' && new Date(txn.created_at).toLocaleDateString('en-CA') === day
        );
        return dailyTxns.reduce((sum, txn) => sum + (txn.amount || 0), 0);
      });

      setChartData({
        labels: days,
        datasets: [
          {
            label: 'Revenue',
            data: revenueData,
            backgroundColor: '#4ECDC4',
            borderColor: '#4ECDC4',
            borderWidth: 1,
          },
          {
            label: 'Expenses',
            data: expenseData,
            backgroundColor: '#FF6B6B',
            borderColor: '#FF6B6B',
            borderWidth: 1,
          },
        ],
      });
    } catch (error) {
      console.error('Unexpected error in fetchFinancialData:', error);
      showToast('An unexpected error occurred while fetching data', 'error');
    } finally {
      setLoading(false);
    }
  }, [filterStartDate, filterEndDate, filterTransactionType]);

  // Helper function to get days between dates
  const getDaysBetweenDates = (start, end) => {
    const days = [];
    let currentDate = new Date(start);
    const endDate = new Date(end);
    while (currentDate <= endDate) {
      days.push(currentDate.toLocaleDateString('en-CA'));
      currentDate.setDate(currentDate.getDate() + 1);
    }
    return days;
  };

  // Helper function to get last 7 days
  const getLast7Days = () => {
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const date = new Date();
      date.setDate(date.getDate() - i);
      days.push(date.toLocaleDateString('en-CA'));
    }
    return days;
  };

  useEffect(() => {
    fetchFinancialData();

    // Real-time subscriptions
    const cashFlowSubscription = supabaseClient
      .channel('cash_flow_changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'cash_flow' }, fetchFinancialData)
      .subscribe();

    const inventorySubscription = supabaseClient
      .channel('fish_inventory_changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'fish_inventory' }, fetchFinancialData)
      .subscribe();

    return () => {
      supabaseClient.removeChannel(cashFlowSubscription);
      supabaseClient.removeChannel(inventorySubscription);
    };
  }, [fetchFinancialData]);

  // Export to CSV
  const exportToCSV = () => {
    const headers = ['Date,Type,Item,Amount'];
    const rows = transactions.map(txn => 
      `${new Date(txn.created_at).toLocaleDateString()},${txn.type === 'income' ? (txn.category ? 'Inflow' : 'Sale') : 'Expense'},${txn.item || '-'},${txn.amount.toLocaleString('en-TZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    );
    const csvContent = [headers, ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    saveAs(blob, 'financial_overview.csv');
    showToast('CSV exported successfully!', 'success');
  };

  // Chart options
  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { position: 'top' },
      title: { display: true, text: 'Daily Revenue vs. Expenses', font: { size: 16 } },
      tooltip: {
        callbacks: {
          label: (context) => `${context.dataset.label}: TZS ${context.raw.toLocaleString('en-TZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
        },
      },
    },
    scales: {
      y: { beginAtZero: true, title: { display: true, text: 'Amount (TZS)' } },
      x: { title: { display: true, text: 'Date' } },
    },
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.5 }}
      className="bg-white p-6 rounded-lg shadow"
    >
      <AnimatePresence>
        {toast && (
          <Toast
            message={toast.message}
            type={toast.type}
            onClose={() => setToast(null)}
          />
        )}
      </AnimatePresence>

      <h2 className="text-3xl font-bold text-secondary mb-6">Financial Overview Report</h2>

      {/* Metrics Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <motion.div
          initial={{ scale: 0.9 }}
          animate={{ scale: 1 }}
          className="p-4 bg-primary text-white rounded-lg shadow"
        >
          <h3 className="text-lg font-semibold">Running Capital</h3>
          {loading ? (
            <div className="flex justify-center items-center h-8">
              <svg className="animate-spin h-6 w-6 text-white" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
              </svg>
            </div>
          ) : (
            <p className="text-2xl">TZS {runningCapital.toLocaleString('en-TZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
          )}
        </motion.div>
        <motion.div
          initial={{ scale: 0.9 }}
          animate={{ scale: 1 }}
          className="p-4 bg-primary text-white rounded-lg shadow"
        >
          <h3 className="text-lg font-semibold">Cash in Hand</h3>
          {loading ? (
            <div className="flex justify-center items-center h-8">
              <svg className="animate-spin h-6 w-6 text-white" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
              </svg>
            </div>
          ) : (
            <p className="text-2xl">TZS {cashInHand.toLocaleString('en-TZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
          )}
        </motion.div>
        <motion.div
          initial={{ scale: 0.9 }}
          animate={{ scale: 1 }}
          className="p-4 bg-primary text-white rounded-lg shadow"
        >
          <h3 className="text-lg font-semibold">Daily Revenue</h3>
          {loading ? (
            <div className="flex justify-center items-center h-8">
              <svg className="animate-spin h-6 w-6 text-white" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
              </svg>
            </div>
          ) : (
            <p className="text-2xl">TZS {dailyRevenue.toLocaleString('en-TZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
          )}
        </motion.div>
        <motion.div
          initial={{ scale: 0.9 }}
          animate={{ scale: 1 }}
          className="p-4 bg-primary text-white rounded-lg shadow"
        >
          <h3 className="text-lg font-semibold">Daily Net Profit</h3>
          {loading ? (
            <div className="flex justify-center items-center h-8">
              <svg className="animate-spin h-6 w-6 text-white" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
              </svg>
            </div>
          ) : (
            <p className="text-2xl">TZS {dailyNetProfit.toLocaleString('en-TZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
          )}
          <span
            className={`text-lg ${
              cashFlowTrend === 'up' ? 'text-green-200' : cashFlowTrend === 'down' ? 'text-red-200' : 'text-gray-200'
            }`}
          >
            {cashFlowTrend === 'up' ? '↑' : cashFlowTrend === 'down' ? '↓' : '—'}
          </span>
        </motion.div>
      </div>

      {/* Filters and Export Buttons */}
      <motion.div
        initial={{ scale: 0.9 }}
        animate={{ scale: 1 }}
        className="p-6 bg-gray-50 rounded-lg shadow border mb-6"
      >
        <h3 className="text-2xl font-semibold text-secondary mb-4">Filter Transactions</h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-4">
          <div>
            <label className="block text-secondary mb-2">Start Date</label>
            <input
              type="date"
              value={filterStartDate}
              onChange={(e) => setFilterStartDate(e.target.value)}
              className="w-full p-2 border rounded"
              disabled={loading}
            />
          </div>
          <div>
            <label className="block text-secondary mb-2">End Date</label>
            <input
              type="date"
              value={filterEndDate}
              onChange={(e) => setFilterEndDate(e.target.value)}
              className="w-full p-2 border rounded"
              disabled={loading}
            />
          </div>
          <div>
            <label className="block text-secondary mb-2">Transaction Type</label>
            <select
              value={filterTransactionType}
              onChange={(e) => setFilterTransactionType(e.target.value)}
              className="w-full p-2 border rounded"
              disabled={loading}
            >
              <option value="All">All</option>
              <option value="Sales">Sales</option>
              <option value="Inflows">Inflows</option>
              <option value="Expenses">Expenses</option>
            </select>
          </div>
        </div>
        <div className="flex gap-4">
          <button
            onClick={exportToCSV}
            className={`p-2 rounded text-white ${loading ? 'bg-gray-400 cursor-not-allowed' : 'bg-primary hover:bg-red-600'}`}
            disabled={loading}
          >
            Export to CSV
          </button>
        </div>
      </motion.div>

      {/* Bar Chart */}
      <motion.div
        initial={{ scale: 0.9 }}
        animate={{ scale: 1 }}
        className="p-6 bg-gray-50 rounded-lg shadow border mb-6"
      >
        <h3 className="text-2xl font-semibold text-secondary mb-4">Revenue vs. Expenses</h3>
        {loading ? (
          <div className="flex justify-center items-center h-64">
            <svg className="animate-spin h-8 w-8 text-primary" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
            </svg>
          </div>
        ) : (
          <div style={{ height: '300px' }}>
            <Bar data={chartData} options={chartOptions} />
          </div>
        )}
      </motion.div>

      {/* Transaction Table */}
      <motion.div
        initial={{ scale: 0.9 }}
        animate={{ scale: 1 }}
        className="p-6 bg-gray-50 rounded-lg shadow border"
      >
        <h3 className="text-2xl font-semibold text-secondary mb-4">Transaction Details</h3>
        {loading ? (
          <div className="flex justify-center items-center h-32">
            <svg className="animate-spin h-8 w-8 text-primary" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
            </svg>
          </div>
        ) : (
          <table className="w-full border-collapse">
            <thead>
              <tr className="bg-secondary text-white">
                <th className="p-2 text-left">Date</th>
                <th className="p-2 text-left">Type</th>
                <th className="p-2 text-left">Item</th>
                <th className="p-2 text-left">Amount</th>
              </tr>
            </thead>
            <tbody>
              {transactions
                .filter(txn => {
                  if (!filterStartDate && !filterEndDate) return true;
                  const txnDate = new Date(txn.created_at).toLocaleDateString('en-CA');
                  return (!filterStartDate || txnDate >= filterStartDate) && (!filterEndDate || txnDate <= filterEndDate);
                })
                .map(txn => (
                  <motion.tr
                    key={txn.id}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="border-b"
                  >
                    <td className="p-2">{new Date(txn.created_at).toLocaleDateString()}</td>
                    <td className="p-2">
                      <span className={txn.type === 'income' ? 'bg-green-500 text-white px-2 py-1 rounded' : 'bg-red-500 text-white px-2 py-1 rounded'}>
                        {txn.type === 'income' ? (txn.category ? 'Inflow' : 'Sale') : 'Expense'}
                      </span>
                    </td>
                    <td className="p-2">{txn.item || '-'}</td>
                    <td className="p-2">TZS {txn.amount.toLocaleString('en-TZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                  </motion.tr>
                ))}
            </tbody>
          </table>
        )}
        {transactions.length === 0 && !loading && <p className="text-gray-600 mt-4">No transactions found.</p>}
      </motion.div>
    </motion.div>
  );
}

export default FinancialOverviewReport;