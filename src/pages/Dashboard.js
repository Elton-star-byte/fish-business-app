import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Line } from 'react-chartjs-2';
import { Chart as ChartJS, LineElement, PointElement, LinearScale, TimeScale, Title, Tooltip, Legend } from 'chart.js';
import { useNavigate } from 'react-router-dom';
import 'chartjs-adapter-date-fns';
import { enUS } from 'date-fns/locale';
import supabase from '../supabaseClient';

// Register Chart.js components
ChartJS.register(LineElement, PointElement, LinearScale, TimeScale, Title, Tooltip, Legend);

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
      className={`fixed bottom-4 right-4 p-4 rounded-lg shadow-lg text-white ${type === 'error' ? 'bg-red-500' : type === 'warning' ? 'bg-yellow-500' : 'bg-green-500'}`}
    >
      {message}
    </motion.div>
  );
};

// NotificationsPanel Component
const NotificationsPanel = ({ notifications, onDismiss }) => {
  const navigate = useNavigate();

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      className="p-4 bg-gray-50 rounded-lg shadow border mt-6"
    >
      <h3 className="text-2xl font-semibold text-secondary mb-4">Notifications</h3>
      {notifications.length === 0 ? (
        <p className="text-gray-600">No active notifications.</p>
      ) : (
        <ul className="space-y-2">
          {notifications.map((notification, index) => (
            <motion.li
              key={index}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className={`p-3 rounded-lg flex justify-between items-center ${notification.type === 'error' ? 'bg-red-100' : 'bg-yellow-100'}`}
            >
              <span className="text-secondary flex-1">{notification.message}</span>
              <div className="flex space-x-2">
                {notification.navigateTo && (
                  <button
                    onClick={() => notification.navigateTo()}
                    className="text-sm text-primary hover:text-red-600 bg-white px-3 py-1 rounded border border-primary"
                  >
                    {notification.actionText || 'View'}
                  </button>
                )}
                <button
                  onClick={() => onDismiss(index)}
                  className="text-sm text-primary hover:text-red-600"
                >
                  Dismiss
                </button>
              </div>
            </motion.li>
          ))}
        </ul>
      )}
    </motion.div>
  );
};

// CapitalModal Component with Chart
const CapitalModal = ({ isOpen, onClose, onFetchHistoricalData, loading, historicalData }) => {
  const [fromDate, setFromDate] = useState(new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toLocaleDateString('en-CA')); // 7 days ago
  const [toDate, setToDate] = useState(new Date().toLocaleDateString('en-CA'));

  const handleFetch = () => {
    if (new Date(fromDate) > new Date(toDate)) {
      alert('From Date cannot be after To Date');
      return;
    }
    onFetchHistoricalData(fromDate, toDate);
  };

  const chartData = {
    datasets: [
      {
        label: 'Business Capital (TZS)',
        data: historicalData?.map(item => ({
          x: new Date(item.date).getTime(),
          y: item.businessCapital,
          trend: item.trend,
        })) || [],
        borderColor: 'rgba(59, 130, 246, 1)', // Blue for Business Capital
        backgroundColor: 'rgba(59, 130, 246, 0.2)',
        pointBackgroundColor: historicalData?.map(item =>
          item.trend === 'up' ? 'green' : item.trend === 'down' ? 'red' : 'gray'
        ) || [],
        pointRadius: 5,
        tension: 0.3,
        fill: true,
      },
      {
        label: 'Daily Net Profit (TZS)',
        data: historicalData?.map(item => ({
          x: new Date(item.date).getTime(),
          y: item.dailyNetProfit,
          trend: item.netProfitTrend,
        })) || [],
        borderColor: 'rgba(34, 197, 94, 1)', // Green for Daily Net Profit
        backgroundColor: 'rgba(34, 197, 94, 0.2)',
        pointBackgroundColor: historicalData?.map(item =>
          item.netProfitTrend === 'up' ? 'green' : item.netProfitTrend === 'down' ? 'red' : 'gray'
        ) || [],
        pointRadius: 5,
        tension: 0.3,
        fill: true,
      },
      {
        label: 'Daily Revenue (TZS)',
        data: historicalData?.map(item => ({
          x: new Date(item.date).getTime(),
          y: item.dailyRevenue,
          trend: item.revenueTrend,
        })) || [],
        borderColor: 'rgba(255, 206, 86, 1)', // Yellow for Daily Revenue
        backgroundColor: 'rgba(255, 206, 86, 0.2)',
        pointBackgroundColor: historicalData?.map(item =>
          item.revenueTrend === 'up' ? 'green' : item.revenueTrend === 'down' ? 'red' : 'gray'
        ) || [],
        pointRadius: 5,
        tension: 0.3,
        fill: true,
      },
    ],
  };

  const chartOptions = {
    responsive: true,
    plugins: {
      legend: {
        position: 'top',
      },
      tooltip: {
        callbacks: {
          label: context => {
            const { y, trend } = context.raw;
            return `TZS ${y.toLocaleString('en-TZ', { minimumFractionDigits: 2 })} (${trend})`;
          },
        },
      },
    },
    scales: {
      x: {
        type: 'time',
        time: {
          unit: 'day',
          displayFormats: { day: 'MMM d' },
          locale: enUS,
        },
        title: { display: true, text: 'Date' },
      },
      y: {
        title: { display: true, text: 'Value (TZS)' },
        beginAtZero: false,
      },
    },
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50"
          role="dialog"
          aria-labelledby="modal-title"
        >
          <motion.div
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.8, opacity: 0 }}
            className="bg-white p-6 rounded-lg shadow-lg w-full max-w-lg"
          >
            <h3 id="modal-title" className="text-2xl font-bold text-secondary mb-4">
              Historical Capital, Profit & Revenue
            </h3>
            <div className="mb-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-secondary mb-2">From Date</label>
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  className="w-full p-2 border rounded"
                  max={toDate}
                />
              </div>
              <div>
                <label className="block text-secondary mb-2">To Date</label>
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  className="w-full p-2 border rounded"
                  max={new Date().toLocaleDateString('en-CA')}
                  min={fromDate}
                />
              </div>
            </div>
            <button
              onClick={handleFetch}
              disabled={loading}
              className={`w-full p-2 rounded text-white mb-4 flex items-center justify-center ${
                loading ? 'bg-gray-400 cursor-not-allowed' : 'bg-primary hover:bg-red-600 transition'
              }`}
            >
              {loading ? (
                <>
                  <svg className="animate-spin h-5 w-5 mr-2 text-white" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
                  </svg>
                  Fetching...
                </>
              ) : (
                'Fetch Data'
              )}
            </button>
            {historicalData && (
              <div className="mb-4">
                <h4 className="text-lg font-semibold text-secondary mb-2">Capital, Profit & Revenue Trend</h4>
                <div className="h-64">
                  <Line data={chartData} options={chartOptions} />
                </div>
                <div className="mt-4">
                  <p className="text-secondary">
                    <strong>Latest Running Capital:</strong> TZS{' '}
                    {historicalData[historicalData.length - 1]?.runningCapital.toLocaleString('en-TZ', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </p>
                  <p className="text-secondary">
                    <strong>Latest Business Capital:</strong> TZS{' '}
                    {historicalData[historicalData.length - 1]?.businessCapital.toLocaleString('en-TZ', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                    <span
                      className={`ml-2 ${
                        historicalData[historicalData.length - 1]?.trend === 'up'
                          ? 'text-green-500'
                          : historicalData[historicalData.length - 1]?.trend === 'down'
                          ? 'text-red-500'
                          : 'text-gray-500'
                      }`}
                    >
                      {historicalData[historicalData.length - 1]?.trend === 'up'
                        ? '↑'
                        : historicalData[historicalData.length - 1]?.trend === 'down'
                        ? '↓'
                        : '—'}
                    </span>
                  </p>
                  <p className="text-secondary">
                    <strong>Latest Daily Net Profit:</strong> TZS{' '}
                    {historicalData[historicalData.length - 1]?.dailyNetProfit.toLocaleString('en-TZ', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                    <span
                      className={`ml-2 ${
                        historicalData[historicalData.length - 1]?.netProfitTrend === 'up'
                          ? 'text-green-500'
                          : historicalData[historicalData.length - 1]?.netProfitTrend === 'down'
                          ? 'text-red-500'
                          : 'text-gray-500'
                      }`}
                    >
                      {historicalData[historicalData.length - 1]?.netProfitTrend === 'up'
                        ? '↑'
                        : historicalData[historicalData.length - 1]?.netProfitTrend === 'down'
                        ? '↓'
                        : '—'}
                    </span>
                  </p>
                  <p className="text-secondary">
                    <strong>Latest Daily Revenue:</strong> TZS{' '}
                    {historicalData[historicalData.length - 1]?.dailyRevenue.toLocaleString('en-TZ', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                    <span
                      className={`ml-2 ${
                        historicalData[historicalData.length - 1]?.revenueTrend === 'up'
                          ? 'text-green-500'
                          : historicalData[historicalData.length - 1]?.revenueTrend === 'down'
                          ? 'text-red-500'
                          : 'text-gray-500'
                      }`}
                    >
                      {historicalData[historicalData.length - 1]?.revenueTrend === 'up'
                        ? '↑'
                        : historicalData[historicalData.length - 1]?.revenueTrend === 'down'
                        ? '↓'
                        : '—'}
                    </span>
                  </p>
                </div>
              </div>
            )}
            <button
              onClick={onClose}
              className="w-full p-2 rounded bg-gray-300 text-secondary hover:bg-gray-400 transition"
            >
              Close
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

function Dashboard() {
  const navigate = useNavigate();
  const [runningCapital, setRunningCapital] = useState(0);
  const [cashInHand, setCashInHand] = useState(0);
  const [totalInventoryValue, setTotalInventoryValue] = useState(0);
  const [dailyRevenue, setDailyRevenue] = useState(0);
  const [dailyNetProfit, setDailyNetProfit] = useState(0);
  const [businessCapital, setBusinessCapital] = useState(0);
  const [recentTransactions, setRecentTransactions] = useState([]);
  const [partialPayments, setPartialPayments] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(false);
  const [modalLoading, setModalLoading] = useState(false);
  const [toast, setToast] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [historicalData, setHistoricalData] = useState(null);
  const [tooltipVisibility, setTooltipVisibility] = useState({
    businessCapital: false,
    runningCapital: false,
    cashInHand: false,
    totalInventoryValue: false,
    dailyRevenue: false,
    dailyNetProfit: false,
  });
  const tooltipRefs = {
    businessCapital: useRef(null),
    runningCapital: useRef(null),
    cashInHand: useRef(null),
    totalInventoryValue: useRef(null),
    dailyRevenue: useRef(null),
    dailyNetProfit: useRef(null),
  };

  const showToast = (message, type) => {
    setToast({ message, type });
  };

  const addNotification = (message, type, navigateTo, actionText) => {
    setNotifications(prev => [...prev, { message, type, navigateTo, actionText }]);
  };

  const dismissNotification = (index) => {
    setNotifications(prev => prev.filter((_, i) => i !== index));
  };

  const handleTooltipToggle = (metric) => {
    setTooltipVisibility(prev => ({
      ...prev,
      [metric]: !prev[metric],
    }));
  };

  const handleClickOutside = (event) => {
    Object.keys(tooltipRefs).forEach(metric => {
      if (tooltipRefs[metric].current && !tooltipRefs[metric].current.contains(event.target)) {
        setTooltipVisibility(prev => ({
          ...prev,
          [metric]: false,
        }));
      }
    });
  };

  useEffect(() => {
    const anyTooltipOpen = Object.values(tooltipVisibility).some(visible => visible);
    if (anyTooltipOpen) {
      document.addEventListener('click', handleClickOutside);
    }
    return () => {
      document.removeEventListener('click', handleClickOutside);
    };
  }, [tooltipVisibility]);

  const fetchMetrics = async () => {
    setLoading(true);
    try {
      const { data: cashFlow, error: cashError } = await supabase
        .from('cash_flow')
        .select('id, amount, type, customer, item, category, description, created_at, quantity')
        .order('created_at', { ascending: false });
      if (cashError) {
        console.error('Error fetching cash flow:', cashError);
        showToast(`Failed to fetch cash flow: ${cashError.message}`, 'error');
        addNotification(`Failed to fetch cash flow: ${cashError.message}`, 'error', () => navigate('/cashflow'), 'View Transactions');
        return;
      }

      const { data: sales, error: salesError } = await supabase
        .from('sales')
        .select('fish_type, quantity, total_price, amount_paid, created_at')
        .order('created_at', { ascending: false });
      if (salesError) {
        console.error('Error fetching sales:', salesError);
        showToast(`Failed to fetch sales: ${salesError.message}`, 'error');
        addNotification(`Failed to fetch sales: ${salesError.message}`, 'error', () => navigate('/cashflow'), 'View Transactions');
        return;
      }

      const { data: partials, error: partialError } = await supabase
        .from('partially_paid_transactions')
        .select('id, item, amount_owed, amount_paid, name, supplier, created_at')
        .order('created_at', { ascending: false });
      if (partialError) {
        console.error('Error fetching partial payments:', partialError);
        showToast(`Failed to fetch partial payments: ${partialError.message}`, 'error');
        addNotification(`Failed to fetch partial payments: ${partialError.message}`, 'error', () => navigate('/cashflow'), 'View Partial Payments');
        return;
      }

      const { data: inventory, error: invError } = await supabase
        .from('fish_inventory')
        .select('fish_type, quantity, price_per_unit');
      if (invError) {
        console.error('Error fetching inventory:', invError);
        showToast(`Failed to fetch inventory: ${invError.message}`, 'error');
        addNotification(`Failed to fetch inventory: ${invError.message}`, 'error', () => navigate('/inventory'), 'Update Inventory');
        return;
      }

      const transactionsWithDescriptions = cashFlow.map(txn => {
        let description = txn.description || '-';
        if (txn.type === 'income' && !txn.category && txn.customer && txn.item) {
          description = `${txn.customer} - ${txn.item}`;
        } else if (txn.type === 'expense') {
          const relatedPartial = partials.find(partial =>
            partial.supplier && partial.item === txn.item && new Date(partial.created_at).toDateString() === new Date(txn.created_at).toDateString()
          );
          if (relatedPartial && relatedPartial.supplier) {
            description = `${txn.item} - ${relatedPartial.supplier}`;
          } else if (txn.item) {
            description = txn.item;
          }
        } else if (txn.type === 'income' && txn.category) {
          description = txn.description || txn.category || '-';
        }
        return { ...txn, description };
      });

      const today = new Date().toLocaleDateString('en-CA');

      const totalIncome = cashFlow
        .filter((txn) => txn.type === 'income')
        .reduce((sum, txn) => sum + (txn.amount || 0), 0);
      const totalExpense = cashFlow
        .filter((txn) => txn.type === 'expense')
        .reduce((sum, txn) => sum + (txn.amount || 0), 0);
      const dailyRevenue = cashFlow
        .filter((txn) => {
          const txnDate = new Date(txn.created_at).toLocaleDateString('en-CA');
          return txn.type === 'income' && txnDate === today;
        })
        .reduce((sum, txn) => sum + (txn.amount || 0), 0);
      const dailyExpense = cashFlow
        .filter((txn) => {
          const txnDate = new Date(txn.created_at).toLocaleDateString('en-CA');
          return txn.type === 'expense' && txnDate === today && !txn.item.includes('Stock');
        })
        .reduce((sum, txn) => sum + (txn.amount || 0), 0);
      const totalValue = inventory.reduce((sum, item) => sum + (item.quantity || 0) * (item.price_per_unit || 0), 0);

      const totalOwedToSuppliers = partials
        .filter(txn => txn.supplier)
        .reduce((sum, txn) => sum + parseFloat(txn.amount_owed || 0), 0);
      const totalOwedByCustomers = partials
        .filter(txn => !txn.supplier)
        .reduce((sum, txn) => sum + parseFloat(txn.amount_owed || 0), 0);

      const dailySales = sales.filter(sale => {
        const saleDate = new Date(sale.created_at).toLocaleDateString('en-CA');
        return saleDate === today;
      });

      let totalSalesProfit = 0;
      const fishTypesSold = [...new Set(dailySales.map(sale => sale.fish_type))];
      const newNotifications = [];

      for (const fishType of fishTypesSold) {
        const salesForFish = dailySales.filter(sale => sale.fish_type === fishType);
        const totalQuantitySold = salesForFish.reduce((sum, sale) => sum + (sale.quantity || 0), 0);
        const totalSaleAmount = salesForFish.reduce((sum, sale) => sum + (sale.total_price || 0), 0);
        const inventoryItem = inventory.find(item => item.fish_type === fishType);
        if (!inventoryItem) {
          console.warn(`No inventory data for fish_type: ${fishType}, skipping profit calculation`);
          showToast(`Missing inventory for ${fishType}, profit calculation incomplete`, 'error');
          newNotifications.push({
            message: `Missing inventory data for ${fishType}. Profit calculations may be inaccurate.`,
            type: 'error',
            navigateTo: () => navigate('/inventory'),
            actionText: 'Update Inventory',
          });
          continue;
        }
        const avgPurchasePrice = inventoryItem.price_per_unit || 0;
        const fishProfit = totalSaleAmount - (totalQuantitySold * avgPurchasePrice);
        totalSalesProfit += fishProfit;

        // Check for low inventory
        if (inventoryItem.quantity < 5) {
          newNotifications.push({
            message: `Low stock for ${fishType}: ${inventoryItem.quantity.toFixed(2)} units remaining. Restock soon.`,
            type: 'warning',
            navigateTo: () => navigate('/inventory'),
            actionText: 'Restock Inventory',
          });
        }
      }

      const dailyNetProfit = totalSalesProfit - dailyExpense;

      // Notification for negative daily net profit
      if (dailyNetProfit < 0) {
        showToast(`Warning: Today's net profit is negative (TZS ${dailyNetProfit.toLocaleString('en-TZ', { minimumFractionDigits: 2 })})`, 'warning');
        newNotifications.push({
          message: `Today's net profit is negative: TZS ${dailyNetProfit.toLocaleString('en-TZ', { minimumFractionDigits: 2 })}. Review sales and expenses.`,
          type: 'warning',
          navigateTo: () => navigate('/cashflow'),
          actionText: 'View Transactions',
        });
      }

      // Notification for high customer balances
      if (totalOwedByCustomers > 50000 || totalOwedByCustomers > 0.1 * (totalIncome - totalExpense + totalValue)) {
        newNotifications.push({
          message: `Customers owe TZS ${totalOwedByCustomers.toLocaleString('en-TZ', { minimumFractionDigits: 2 })}. Follow up on partial payments.`,
          type: 'warning',
          navigateTo: () => navigate('/cashflow'),
          actionText: 'Review Partial Payments',
        });
      }

      // Notification for overdue partial payments (older than 7 days)
      const overduePartials = partials.filter(txn => !txn.supplier && new Date(txn.created_at) < new Date(Date.now() - 7 * 24 * 60 * 60 * 1000));
      if (overduePartials.length > 0) {
        const uniquePeopleCount = [...new Set(overduePartials.map(txn => txn.name))].length;
        const totalAmountOwed = overduePartials.reduce((sum, txn) => sum + parseFloat(txn.amount_owed || 0), 0);
        newNotifications.push({
          message: `${uniquePeopleCount} customers have overdue payments totaling TZS ${totalAmountOwed.toLocaleString('en-TZ', { minimumFractionDigits: 2 })}. Review partial payments.`,
          type: 'warning',
          navigateTo: () => navigate('/cashflow'),
          actionText: 'Review Partial Payments',
        });
      }

      const calculatedRunningCapital = (totalIncome - totalExpense) + totalValue;
      const calculatedBusinessCapital = calculatedRunningCapital + totalOwedByCustomers - totalOwedToSuppliers;

      // Notification for significant capital change (compare with previous day)
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      const yesterdayStart = new Date(yesterday.toLocaleDateString('en-CA'));
      yesterdayStart.setHours(0, 0, 0, 0);
      const yesterdayEnd = new Date(yesterdayStart);
      yesterdayEnd.setHours(23, 59, 59, 999);
      const { data: yesterdayCashFlow, error: yesterdayCashError } = await supabase
        .from('cash_flow')
        .select('amount, type')
        .gte('created_at', yesterdayStart.toISOString())
        .lte('created_at', yesterdayEnd.toISOString());
      if (yesterdayCashError) {
        console.error('Error fetching yesterday cash flow:', yesterdayCashError);
      } else {
        const yesterdayIncome = yesterdayCashFlow
          .filter(txn => txn.type === 'income')
          .reduce((sum, txn) => sum + (txn.amount || 0), 0);
        const yesterdayExpense = yesterdayCashFlow
          .filter(txn => txn.type === 'expense')
          .reduce((sum, txn) => sum + (txn.amount || 0), 0);
        const yesterdayRunningCapital = (yesterdayIncome - yesterdayExpense) + totalValue;
        const yesterdayBusinessCapital = yesterdayRunningCapital + totalOwedByCustomers - totalOwedToSuppliers;
        const capitalChangePercent = Math.abs((calculatedBusinessCapital - yesterdayBusinessCapital) / (yesterdayBusinessCapital || 1)) * 100;
        if (capitalChangePercent > 20) {
          const trend = calculatedBusinessCapital > yesterdayBusinessCapital ? 'increased' : 'decreased';
          newNotifications.push({
            message: `Business capital ${trend} significantly: TZS ${calculatedBusinessCapital.toLocaleString('en-TZ', { minimumFractionDigits: 2 })}.`,
            type: 'warning',
            navigateTo: () => setIsModalOpen(true),
            actionText: 'View Trends',
          });
        }
      }

      setNotifications(newNotifications);
      setCashInHand(totalIncome - totalExpense);
      setTotalInventoryValue(totalValue);
      setRunningCapital(calculatedRunningCapital);
      setBusinessCapital(calculatedBusinessCapital);
      setDailyRevenue(dailyRevenue);
      setDailyNetProfit(dailyNetProfit);
      setRecentTransactions(transactionsWithDescriptions.slice(0, 10));
      setPartialPayments(partials || []);
    } catch (error) {
      console.error('Unexpected error in fetchMetrics:', error);
      showToast('An unexpected error occurred while fetching data', 'error');
      addNotification('An unexpected error occurred while fetching data', 'error', () => navigate('/dashboard'), 'Refresh Dashboard');
    } finally {
      setLoading(false);
    }
  };

  const fetchHistoricalData = async (fromDate, toDate) => {
    setModalLoading(true);
    try {
      const fromDateStart = new Date(fromDate);
      fromDateStart.setHours(0, 0, 0, 0);
      const toDateEnd = new Date(toDate);
      toDateEnd.setHours(23, 59, 59, 999);

      const { data: cashFlow, error: cashError } = await supabase
        .from('cash_flow')
        .select('amount, type, created_at, item, quantity')
        .gte('created_at', fromDateStart.toISOString())
        .lte('created_at', toDateEnd.toISOString())
        .order('created_at', { ascending: true });
      if (cashError) {
        console.error('Error fetching historical cash flow:', cashError);
        showToast(`Failed to fetch historical cash flow: ${cashError.message}`, 'error');
        addNotification(`Failed to fetch historical cash flow: ${cashError.message}`, 'error', () => navigate('/cashflow'), 'View Transactions');
        return;
      }

      const { data: sales, error: salesError } = await supabase
        .from('sales')
        .select('fish_type, quantity, total_price, amount_paid, created_at')
        .gte('created_at', fromDateStart.toISOString())
        .lte('created_at', toDateEnd.toISOString())
        .order('created_at', { ascending: true });
      if (salesError) {
        console.error('Error fetching historical sales:', salesError);
        showToast(`Failed to fetch historical sales: ${salesError.message}`, 'error');
        addNotification(`Failed to fetch historical sales: ${salesError.message}`, 'error', () => navigate('/cashflow'), 'View Transactions');
        return;
      }

      const { data: partials, error: partialError } = await supabase
        .from('partially_paid_transactions')
        .select('amount_owed, supplier, created_at')
        .gte('created_at', fromDateStart.toISOString())
        .lte('created_at', toDateEnd.toISOString())
        .order('created_at', { ascending: true });
      if (partialError) {
        console.error('Error fetching historical partial payments:', partialError);
        showToast(`Failed to fetch historical partial payments: ${partialError.message}`, 'error');
        addNotification(`Failed to fetch historical partial payments: ${partialError.message}`, 'error', () => navigate('/cashflow'), 'View Partial Payments');
        return;
      }

      const { data: inventory, error: invError } = await supabase
        .from('fish_inventory')
        .select('fish_type, quantity, price_per_unit');
      if (invError) {
        console.error('Error fetching inventory:', invError);
        showToast(`Failed to fetch inventory: ${invError.message}`, 'error');
        addNotification(`Failed to fetch inventory: ${invError.message}`, 'error', () => navigate('/inventory'), 'Update Inventory');
        return;
      }

      const totalValue = inventory.reduce((sum, item) => sum + (item.quantity || 0) * (item.price_per_unit || 0), 0);

      // Generate date range
      const dateRange = [];
      let currentDate = new Date(fromDateStart);
      while (currentDate <= toDateEnd) {
        dateRange.push(new Date(currentDate).toLocaleDateString('en-CA'));
        currentDate.setDate(currentDate.getDate() + 1);
      }

      const historicalData = dateRange.map(date => {
        const dateStart = new Date(date);
        dateStart.setHours(0, 0, 0, 0);
        const dateEnd = new Date(date);
        dateEnd.setHours(23, 59, 59, 999);

        const dayCashFlow = cashFlow.filter(txn => {
          const txnDate = new Date(txn.created_at).toLocaleDateString('en-CA');
          return txnDate === date;
        });
        const daySales = sales.filter(sale => {
          const saleDate = new Date(sale.created_at).toLocaleDateString('en-CA');
          return saleDate === date;
        });
        const dayPartials = partials.filter(txn => {
          const txnDate = new Date(txn.created_at).toLocaleDateString('en-CA');
          return txnDate === date;
        });

        const totalIncome = dayCashFlow
          .filter(txn => txn.type === 'income')
          .reduce((sum, txn) => sum + (txn.amount || 0), 0);
        const totalExpense = dayCashFlow
          .filter(txn => txn.type === 'expense')
          .reduce((sum, txn) => sum + (txn.amount || 0), 0);
        const totalOwedToSuppliers = dayPartials
          .filter(txn => txn.supplier)
          .reduce((sum, txn) => sum + parseFloat(txn.amount_owed || 0), 0);
        const totalOwedByCustomers = dayPartials
          .filter(txn => !txn.supplier)
          .reduce((sum, txn) => sum + parseFloat(txn.amount_owed || 0), 0);

        const dailyRevenue = dayCashFlow
          .filter(txn => txn.type === 'income')
          .reduce((sum, txn) => sum + (txn.amount || 0), 0);

        const dailyExpense = dayCashFlow
          .filter(txn => txn.type === 'expense' && !txn.item.includes('Stock'))
          .reduce((sum, txn) => sum + (txn.amount || 0), 0);

        let totalSalesProfit = 0;
        const fishTypesSold = [...new Set(daySales.map(sale => sale.fish_type))];
        for (const fishType of fishTypesSold) {
          const salesForFish = daySales.filter(sale => sale.fish_type === fishType);
          const totalQuantitySold = salesForFish.reduce((sum, sale) => sum + (sale.quantity || 0), 0);
          const totalSaleAmount = salesForFish.reduce((sum, sale) => sum + (sale.total_price || 0), 0);
          const inventoryItem = inventory.find(item => item.fish_type === fishType);
          if (!inventoryItem) continue;
          const avgPurchasePrice = inventoryItem.price_per_unit || 0;
          const fishProfit = totalSaleAmount - (totalQuantitySold * avgPurchasePrice);
          totalSalesProfit += fishProfit;
        }
        const dailyNetProfit = totalSalesProfit - dailyExpense;

        const runningCapital = (totalIncome - totalExpense) + totalValue;
        const businessCapital = runningCapital + totalOwedByCustomers - totalOwedToSuppliers;

        return { date, runningCapital, businessCapital, dailyNetProfit, dailyRevenue };
      });

      // Add trend information
      const dataWithTrends = historicalData.map((item, index) => {
        let trend = 'neutral';
        let netProfitTrend = 'neutral';
        let revenueTrend = 'neutral';
        if (index > 0) {
          const prevCapital = historicalData[index - 1].businessCapital;
          if (item.businessCapital > prevCapital) {
            trend = 'up';
          } else if (item.businessCapital < prevCapital) {
            trend = 'down';
          }

          const prevNetProfit = historicalData[index - 1].dailyNetProfit;
          if (item.dailyNetProfit > prevNetProfit) {
            netProfitTrend = 'up';
          } else if (item.dailyNetProfit < prevNetProfit) {
            netProfitTrend = 'down';
          }

          const prevRevenue = historicalData[index - 1].dailyRevenue;
          if (item.dailyRevenue > prevRevenue) {
            revenueTrend = 'up';
          } else if (item.dailyRevenue < prevRevenue) {
            revenueTrend = 'down';
          }
        }
        return { ...item, trend, netProfitTrend, revenueTrend };
      });

      setHistoricalData(dataWithTrends);
    } catch (error) {
      console.error('Unexpected error in fetchHistoricalData:', error);
      showToast('An unexpected error occurred while fetching historical data', 'error');
      addNotification('An unexpected error occurred while fetching historical data', 'error', () => setIsModalOpen(true), 'View Trends');
    } finally {
      setModalLoading(false);
    }
  };

  useEffect(() => {
    fetchMetrics();

    const cashFlowSubscription = supabase
      .channel('cash_flow_changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'cash_flow' }, () => {
        console.log('Cash flow subscription triggered');
        fetchMetrics();
      })
      .subscribe();

    const partialsSubscription = supabase
      .channel('partial_payments_changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'partially_paid_transactions' }, () => {
        console.log('Partial payments subscription triggered');
        fetchMetrics();
      })
      .subscribe();

    const inventorySubscription = supabase
      .channel('fish_inventory_changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'fish_inventory' }, () => {
        console.log('Inventory subscription triggered');
        fetchMetrics();
      })
      .subscribe();

    const salesSubscription = supabase
      .channel('sales_changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'sales' }, () => {
        console.log('Sales subscription triggered');
        fetchMetrics();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(cashFlowSubscription);
      supabase.removeChannel(partialsSubscription);
      supabase.removeChannel(inventorySubscription);
      supabase.removeChannel(salesSubscription);
    };
  }, [navigate]);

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

      <CapitalModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onFetchHistoricalData={fetchHistoricalData}
        loading={modalLoading}
        historicalData={historicalData}
      />

      <h2 className="text-3xl font-bold text-secondary mb-6">Dashboard</h2>

      {/* Metrics Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-4 mb-8">
        <motion.button
          initial={{ scale: 0.9 }}
          animate={{ scale: 1 }}
          onClick={() => setIsModalOpen(true)}
          className="p-6 bg-gradient-to-r from-blue-600 to-blue-800 text-white rounded-lg shadow-lg border border-blue-300 col-span-1 md:col-span-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
          aria-label="View Historical Business Capital"
        >
          <div className="flex items-center">
            <h3 className="text-xl font-bold mb-2">Business Capital</h3>
            <div className="relative ml-2" ref={tooltipRefs.businessCapital}>
              <svg
                className="w-5 h-5 text-white cursor-pointer"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                aria-label="Business Capital Formula"
                tabIndex="0"
                role="button"
                onClick={() => handleTooltipToggle('businessCapital')}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    handleTooltipToggle('businessCapital');
                  }
                }}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                />
              </svg>
              <AnimatePresence>
                {tooltipVisibility.businessCapital && (
                  <>
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 0.5 }}
                      exit={{ opacity: 0 }}
                      className="fixed inset-0 bg-black z-40 md:hidden"
                    />
                    <motion.div
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 10 }}
                      className="absolute left-0 top-6 w-64 p-2 bg-gray-800 text-white text-sm rounded-lg shadow-lg z-50 md:group-hover:opacity-100 md:opacity-0 transition-opacity duration-200"
                    >
                      Business Capital is calculated as: Running Capital + Total Owed by Customers - Total Owed to Suppliers. It represents the net financial position of the business, including cash, inventory value, and outstanding balances.
                    </motion.div>
                  </>
                )}
              </AnimatePresence>
            </div>
          </div>
          {loading ? (
            <div className="flex justify-center items-center h-10">
              <svg className="animate-spin h-8 w-8 text-white" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
              </svg>
            </div>
          ) : (
            <p className={`text-3xl font-semibold ${businessCapital < 0 ? 'text-red-300' : ''}`}>
              TZS {businessCapital.toLocaleString('en-TZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </p>
          )}
        </motion.button>
        <motion.div
          initial={{ scale: 0.9 }}
          animate={{ scale: 1 }}
          className="p-4 bg-primary text-white rounded-lg shadow"
        >
          <div className="flex items-center">
            <h3 className="text-lg font-semibold">Running Capital</h3>
            <div className="relative ml-2" ref={tooltipRefs.runningCapital}>
              <svg
                className="w-5 h-5 text-white cursor-pointer"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                aria-label="Running Capital Definition"
                tabIndex="0"
                role="button"
                onClick={() => handleTooltipToggle('runningCapital')}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    handleTooltipToggle('runningCapital');
                  }
                }}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                />
              </svg>
              <AnimatePresence>
                {tooltipVisibility.runningCapital && (
                  <>
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 0.5 }}
                      exit={{ opacity: 0 }}
                      className="fixed inset-0 bg-black z-40 md:hidden"
                    />
                    <motion.div
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 10 }}
                      className="absolute left-0 top-6 w-64 p-2 bg-gray-800 text-white text-sm rounded-lg shadow-lg z-50 md:group-hover:opacity-100 md:opacity-0 transition-opacity duration-200"
                    >
                      Running Capital is calculated as: Total Income - Total Expenses + Total Inventory Value. It represents the business's available capital from cash flow and inventory.
                    </motion.div>
                  </>
                )}
              </AnimatePresence>
            </div>
          </div>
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
          <div className="flex items-center">
            <h3 className="text-lg font-semibold">Cash in Hand</h3>
            <div className="relative ml-2" ref={tooltipRefs.cashInHand}>
              <svg
                className="w-5 h-5 text-white cursor-pointer"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                aria-label="Cash in Hand Definition"
                tabIndex="0"
                role="button"
                onClick={() => handleTooltipToggle('cashInHand')}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    handleTooltipToggle('cashInHand');
                  }
                }}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                />
              </svg>
              <AnimatePresence>
                {tooltipVisibility.cashInHand && (
                  <>
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 0.5 }}
                      exit={{ opacity: 0 }}
                      className="fixed inset-0 bg-black z-40 md:hidden"
                    />
                    <motion.div
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 10 }}
                      className="absolute left-0 top-6 w-64 p-2 bg-gray-800 text-white text-sm rounded-lg shadow-lg z-50 md:group-hover:opacity-100 md:opacity-0 transition-opacity duration-200"
                    >
                      Cash in Hand is calculated as: Total Income - Total Expenses. It represents the net cash flow from all transactions.
                    </motion.div>
                  </>
                )}
              </AnimatePresence>
            </div>
          </div>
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
          <div className="flex items-center">
            <h3 className="text-lg font-semibold">Total Inventory Value</h3>
            <div className="relative ml-2" ref={tooltipRefs.totalInventoryValue}>
              <svg
                className="w-5 h-5 text-white cursor-pointer"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                aria-label="Total Inventory Value Definition"
                tabIndex="0"
                role="button"
                onClick={() => handleTooltipToggle('totalInventoryValue')}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    handleTooltipToggle('totalInventoryValue');
                  }
                }}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                />
              </svg>
              <AnimatePresence>
                {tooltipVisibility.totalInventoryValue && (
                  <>
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 0.5 }}
                      exit={{ opacity: 0 }}
                      className="fixed inset-0 bg-black z-40 md:hidden"
                    />
                    <motion.div
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 10 }}
                      className="absolute left-0 top-6 w-64 p-2 bg-gray-800 text-white text-sm rounded-lg shadow-lg z-50 md:group-hover:opacity-100 md:opacity-0 transition-opacity duration-200"
                    >
                      Total Inventory Value is the sum of the quantity of each item multiplied by its price per unit. It represents the current value of all stock.
                    </motion.div>
                  </>
                )}
              </AnimatePresence>
            </div>
          </div>
          {loading ? (
            <div className="flex justify-center items-center h-8">
              <svg className="animate-spin h-6 w-6 text-white" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
              </svg>
            </div>
          ) : (
            <p className="text-2xl">TZS {totalInventoryValue.toLocaleString('en-TZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
          )}
        </motion.div>
        <motion.div
          initial={{ scale: 0.9 }}
          animate={{ scale: 1 }}
          className="p-4 bg-primary text-white rounded-lg shadow"
        >
          <div className="flex items-center">
            <h3 className="text-lg font-semibold">Daily Revenue</h3>
            <div className="relative ml-2" ref={tooltipRefs.dailyRevenue}>
              <svg
                className="w-5 h-5 text-white cursor-pointer"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                aria-label="Daily Revenue Definition"
                tabIndex="0"
                role="button"
                onClick={() => handleTooltipToggle('dailyRevenue')}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    handleTooltipToggle('dailyRevenue');
                  }
                }}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                />
              </svg>
              <AnimatePresence>
                {tooltipVisibility.dailyRevenue && (
                  <>
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 0.5 }}
                      exit={{ opacity: 0 }}
                      className="fixed inset-0 bg-black z-40 md:hidden"
                    />
                    <motion.div
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 10 }}
                      className="absolute left-0 top-6 w-64 p-2 bg-gray-800 text-white text-sm rounded-lg shadow-lg z-50 md:group-hover:opacity-100 md:opacity-0 transition-opacity duration-200"
                    >
                      Daily Revenue is the total cash received from sales and additional payments on partially paid sales transactions recorded today.
                    </motion.div>
                  </>
                )}
              </AnimatePresence>
            </div>
          </div>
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
          <div className="flex items-center">
            <h3 className="text-lg font-semibold">Daily Net Profit</h3>
            <div className="relative ml-2" ref={tooltipRefs.dailyNetProfit}>
              <svg
                className="w-5 h-5 text-white cursor-pointer"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                aria-label="Daily Net Profit Definition"
                tabIndex="0"
                role="button"
                onClick={() => handleTooltipToggle('dailyNetProfit')}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    handleTooltipToggle('dailyNetProfit');
                  }
                }}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                />
              </svg>
              <AnimatePresence>
                {tooltipVisibility.dailyNetProfit && (
                  <>
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 0.5 }}
                      exit={{ opacity: 0 }}
                      className="fixed inset-0 bg-black z-40 md:hidden"
                    />
                    <motion.div
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 10 }}
                      className="absolute left-0 top-6 w-64 p-2 bg-gray-800 text-white text-sm rounded-lg shadow-lg z-50 md:group-hover:opacity-100 md:opacity-0 transition-opacity duration-200"
                    >
                      Daily Net Profit is calculated as: Total Sales Revenue (full sale amounts) - Cost of Goods Sold - Daily Expenses (excluding stock purchases). It reflects the daily profitability from sales, recognizing revenue when earned.
                    </motion.div>
                  </>
                )}
              </AnimatePresence>
            </div>
          </div>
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
        </motion.div>
      </div>

      {/* Notifications Panel */}
      <NotificationsPanel notifications={notifications} onDismiss={dismissNotification} />

      {/* Two-column layout for Recent Transactions and Partially Paid Transactions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <motion.div
          initial={{ scale: 0.9 }}
          animate={{ scale: 1 }}
          className="p-6 bg-gray-50 rounded-lg shadow border"
        >
          <h3 className="text-2xl font-semibold text-secondary mb-4">Recent Transactions</h3>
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
                  <th className="p-2 text-left">Description</th>
                  <th className="p-2 text-left">Amount</th>
                  <th className="p-2 text-left">Type</th>
                  <th className="p-2 text-left">Date</th>
                </tr>
              </thead>
              <tbody>
                {recentTransactions.map((txn) => (
                  <motion.tr
                    key={txn.id}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="border-b"
                  >
                    <td className="p-2">{txn.description}</td>
                    <td className="p-2">TZS {txn.amount.toLocaleString('en-TZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                    <td className="p-2">{txn.type}</td>
                    <td className="p-2">{new Date(txn.created_at).toLocaleDateString()}</td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
          )}
          {recentTransactions.length === 0 && !loading && <p className="text-gray-600 mt-4">No recent transactions found.</p>}
        </motion.div>

        <motion.div
          initial={{ scale: 0.9 }}
          animate={{ scale: 1 }}
          className="p-6 bg-gray-50 rounded-lg shadow border"
        >
          <h3 className="text-2xl font-semibold text-secondary mb-4">Partially Paid Transactions</h3>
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
                  <th className="p-2 text-left">Name</th>
                  <th className="p-2 text-left">Item</th>
                  <th className="p-2 text-left">Amount Owed</th>
                  <th className="p-2 text-left">Amount Paid</th>
                </tr>
              </thead>
              <tbody>
                {partialPayments.map((txn) => (
                  <motion.tr
                    key={txn.id}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="border-b"
                  >
                    <td className="p-2">{txn.name || txn.supplier || '-'}</td>
                    <td className="p-2">{txn.item}</td>
                    <td className="p-2">TZS {txn.amount_owed.toLocaleString('en-TZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                    <td className="p-2">TZS {txn.amount_paid.toLocaleString('en-TZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
          )}
          {partialPayments.length === 0 && !loading && <p className="text-gray-600 mt-4">No partially paid transactions found.</p>}
        </motion.div>
      </div>
    </motion.div>
  );
}

export default Dashboard;