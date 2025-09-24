import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import supabaseClient from '../../supabaseClient';
import { Line } from 'react-chartjs-2';
import { Chart as ChartJS, LineElement, CategoryScale, LinearScale, PointElement, Tooltip, Legend } from 'chart.js';
import { saveAs } from 'file-saver';

// Register Chart.js components
ChartJS.register(LineElement, CategoryScale, LinearScale, PointElement, Tooltip, Legend);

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

function SalesPerformanceReport() {
  const [salesData, setSalesData] = useState([]);
  const [chartData, setChartData] = useState({ labels: [], datasets: [] });
  const [filterStartDate, setFilterStartDate] = useState('');
  const [filterEndDate, setFilterEndDate] = useState('');
  const [filterFishType, setFilterFishType] = useState('');
  const [filterCustomer, setFilterCustomer] = useState('');
  const [sortColumn, setSortColumn] = useState('totalRevenue');
  const [sortDirection, setSortDirection] = useState('desc');
  const [fishTypes, setFishTypes] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState(null);

  const showToast = (message, type) => {
    setToast({ message, type });
  };

  const fetchSalesData = useCallback(async () => {
    setLoading(true);
    try {
      // Fetch cash flow data (sales only)
      const { data: cashFlow, error: cashError } = await supabaseClient
        .from('cash_flow')
        .select('id, item, quantity, amount, customer, created_at, category')
        .eq('type', 'income')
        .is('category', null)
        .order('created_at', { ascending: false });
      if (cashError) {
        console.error('Error fetching cash flow:', cashError);
        showToast(`Failed to fetch sales data: ${cashError.message}`, 'error');
        return;
      }

      // Fetch inventory for profit calculations
      const { data: inventory, error: invError } = await supabaseClient
        .from('fish_inventory')
        .select('fish_type, price_per_unit');
      if (invError) {
        console.error('Error fetching inventory:', invError);
        showToast(`Failed to fetch inventory: ${invError.message}`, 'error');
        return;
      }

      // Process sales data
      const fishTypesSet = new Set(cashFlow.map(txn => txn.item.replace(' Sale', '')));
      const uniqueFishTypes = [...fishTypesSet];
      const customersSet = new Set(cashFlow.map(txn => txn.customer).filter(c => c));
      const uniqueCustomers = [...customersSet];

      const salesByFishType = uniqueFishTypes.map(fishType => {
        const salesForFish = cashFlow.filter(txn => txn.item.replace(' Sale', '') === fishType);
        const totalQuantity = salesForFish.reduce((sum, txn) => sum + (txn.quantity || 0), 0);
        const totalRevenue = salesForFish.reduce((sum, txn) => sum + (txn.amount || 0), 0);
        const inventoryItem = inventory.find(item => item.fish_type === fishType);
        const avgPurchasePrice = inventoryItem ? inventoryItem.price_per_unit || 0 : 0;
        const profitMargin = totalRevenue - (totalQuantity * avgPurchasePrice);
        const topCustomer = salesForFish.reduce((top, txn) => {
          if (!txn.customer) return top;
          const customerSales = salesForFish.filter(t => t.customer === txn.customer).reduce((sum, t) => sum + (t.amount || 0), 0);
          return !top || customerSales > top.sales ? { name: txn.customer, sales: customerSales } : top;
        }, null);

        return {
          fishType,
          totalQuantity,
          totalRevenue,
          profitMargin,
          topCustomer: topCustomer ? topCustomer.name : '-',
        };
      });

      // Apply filters
      let filteredSales = salesByFishType;
      if (filterFishType) {
        filteredSales = filteredSales.filter(sale => sale.fishType === filterFishType);
      }
      if (filterCustomer) {
        filteredSales = filteredSales.filter(sale => sale.topCustomer === filterCustomer);
      }
      if (filterStartDate && filterEndDate) {
        filteredSales = filteredSales.filter(sale => {
          const salesForFish = cashFlow.filter(txn => 
            txn.item.replace(' Sale', '') === sale.fishType &&
            new Date(txn.created_at).toLocaleDateString('en-CA') >= filterStartDate &&
            new Date(txn.created_at).toLocaleDateString('en-CA') <= filterEndDate
          );
          return salesForFish.length > 0;
        });
      }

      // Apply sorting
      filteredSales.sort((a, b) => {
        const aValue = a[sortColumn];
        const bValue = b[sortColumn];
        if (sortColumn === 'fishType' || sortColumn === 'topCustomer') {
          return sortDirection === 'asc' ? aValue.localeCompare(bValue) : bValue.localeCompare(aValue);
        }
        return sortDirection === 'asc' ? aValue - bValue : bValue - aValue;
      });

      setSalesData(filteredSales);
      setFishTypes(uniqueFishTypes);
      setCustomers(uniqueCustomers);

      // Prepare chart data for sales revenue by fish type
      const days = filterStartDate && filterEndDate ? getDaysBetweenDates(filterStartDate, filterEndDate) : getLast7Days();
      const datasets = uniqueFishTypes.map(fishType => {
        const salesForFish = cashFlow.filter(txn => txn.item.replace(' Sale', '') === fishType);
        const data = days.map(day => {
          const dailySales = salesForFish.filter(txn => new Date(txn.created_at).toLocaleDateString('en-CA') === day);
          return dailySales.reduce((sum, txn) => sum + (txn.amount || 0), 0);
        });
        return {
          label: fishType,
          data,
          borderColor: getRandomColor(),
          backgroundColor: getRandomColor(0.2),
          fill: false,
        };
      });

      setChartData({
        labels: days,
        datasets,
      });
    } catch (error) {
      console.error('Unexpected error in fetchSalesData:', error);
      showToast('An unexpected error occurred while fetching data', 'error');
    } finally {
      setLoading(false);
    }
  }, [filterStartDate, filterEndDate, filterFishType, filterCustomer, sortColumn, sortDirection]);

  // Helper function to get days between dates
  const getDaysBetweenDates = (start, end) => {
    const days = [];
    const startDate = new Date(start);
    const endDate = new Date(end);
    for (let d = startDate; d <= endDate; d.setDate(d.getDate() + 1)) {
      days.push(new Date(d).toLocaleDateString('en-CA'));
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

  // Helper function to generate random colors for chart
  const getRandomColor = (opacity = 1) => {
    const colors = ['#4ECDC4', '#FF6B6B', '#FFE66D', '#1A535C', '#F7FFF7', '#FF4E50', '#F9C80E'];
    return colors[Math.floor(Math.random() * colors.length)] + (opacity < 1 ? Math.round(opacity * 255).toString(16) : '');
  };

  useEffect(() => {
    fetchSalesData();

    // Real-time subscriptions
    const cashFlowSubscription = supabaseClient
      .channel('cash_flow_changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'cash_flow' }, fetchSalesData)
      .subscribe();

    const inventorySubscription = supabaseClient
      .channel('fish_inventory_changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'fish_inventory' }, fetchSalesData)
      .subscribe();

    return () => {
      supabaseClient.removeChannel(cashFlowSubscription);
      supabaseClient.removeChannel(inventorySubscription);
    };
  }, [fetchSalesData]);

  // Handle sorting
  const handleSort = (column) => {
    if (sortColumn === column) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortColumn(column);
      setSortDirection('desc');
    }
  };

  // Export to CSV
  const exportToCSV = () => {
    const headers = ['Fish Type,Total Quantity Sold,Total Revenue (TZS),Profit Margin (TZS),Top Customer'];
    const rows = salesData.map(sale => 
      `${sale.fishType},${sale.totalQuantity},${sale.totalRevenue.toLocaleString('en-TZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 })},${sale.profitMargin.toLocaleString('en-TZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 })},${sale.topCustomer}`
    );
    const csvContent = [headers, ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    saveAs(blob, 'sales_performance.csv');
    showToast('CSV exported successfully!', 'success');
  };

  // Chart options
  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { position: 'top' },
      title: { display: true, text: 'Sales Revenue by Fish Type', font: { size: 16 } },
      tooltip: {
        callbacks: {
          label: (context) => `${context.dataset.label}: TZS ${context.raw.toLocaleString('en-TZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
        },
      },
    },
    scales: {
      y: { beginAtZero: true, title: { display: true, text: 'Revenue (TZS)' } },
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

      <h2 className="text-3xl font-bold text-secondary mb-6">Sales Performance Report</h2>

      {/* Filters */}
      <motion.div
        initial={{ scale: 0.9 }}
        animate={{ scale: 1 }}
        className="p-6 bg-gray-50 rounded-lg shadow border mb-6"
      >
        <h3 className="text-2xl font-semibold text-secondary mb-4">Filter Sales</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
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
            <label className="block text-secondary mb-2">Fish Type</label>
            <select
              value={filterFishType}
              onChange={(e) => setFilterFishType(e.target.value)}
              className="w-full p-2 border rounded"
              disabled={loading}
            >
              <option value="">All Fish Types</option>
              {fishTypes.map(type => (
                <option key={type} value={type}>{type}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-secondary mb-2">Customer</label>
            <select
              value={filterCustomer}
              onChange={(e) => setFilterCustomer(e.target.value)}
              className="w-full p-2 border rounded"
              disabled={loading}
            >
              <option value="">All Customers</option>
              {customers.map(customer => (
                <option key={customer} value={customer}>{customer}</option>
              ))}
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

      {/* Line Chart */}
      <motion.div
        initial={{ scale: 0.9 }}
        animate={{ scale: 1 }}
        className="p-6 bg-gray-50 rounded-lg shadow border mb-6"
      >
        <h3 className="text-2xl font-semibold text-secondary mb-4">Sales Revenue by Fish Type</h3>
        {loading ? (
          <div className="flex justify-center items-center h-64">
            <svg className="animate-spin h-8 w-8 text-primary" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
            </svg>
          </div>
        ) : (
          <div style={{ height: '300px' }}>
            <Line data={chartData} options={chartOptions} />
          </div>
        )}
      </motion.div>

      {/* Sales Table */}
      <motion.div
        initial={{ scale: 0.9 }}
        animate={{ scale: 1 }}
        className="p-6 bg-gray-50 rounded-lg shadow border"
      >
        <h3 className="text-2xl font-semibold text-secondary mb-4">Sales Details</h3>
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
                <th className="p-2 text-left cursor-pointer" onClick={() => handleSort('fishType')}>
                  Fish Type {sortColumn === 'fishType' && (sortDirection === 'asc' ? '↑' : '↓')}
                </th>
                <th className="p-2 text-left cursor-pointer" onClick={() => handleSort('totalQuantity')}>
                  Total Quantity Sold {sortColumn === 'totalQuantity' && (sortDirection === 'asc' ? '↑' : '↓')}
                </th>
                <th className="p-2 text-left cursor-pointer" onClick={() => handleSort('totalRevenue')}>
                  Total Revenue (TZS) {sortColumn === 'totalRevenue' && (sortDirection === 'asc' ? '↑' : '↓')}
                </th>
                <th className="p-2 text-left cursor-pointer" onClick={() => handleSort('profitMargin')}>
                  Profit Margin (TZS) {sortColumn === 'profitMargin' && (sortDirection === 'asc' ? '↑' : '↓')}
                </th>
                <th className="p-2 text-left cursor-pointer" onClick={() => handleSort('topCustomer')}>
                  Top Customer {sortColumn === 'topCustomer' && (sortDirection === 'asc' ? '↑' : '↓')}
                </th>
              </tr>
            </thead>
            <tbody>
              {salesData.map((sale, index) => (
                <motion.tr
                  key={index}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="border-b"
                >
                  <td className="p-2">{sale.fishType}</td>
                  <td className="p-2">{sale.totalQuantity}</td>
                  <td className="p-2">{sale.totalRevenue.toLocaleString('en-TZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                  <td className="p-2">{sale.profitMargin.toLocaleString('en-TZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                  <td className="p-2">{sale.topCustomer}</td>
                </motion.tr>
              ))}
            </tbody>
          </table>
        )}
        {salesData.length === 0 && !loading && <p className="text-gray-600 mt-4">No sales data found.</p>}
      </motion.div>
    </motion.div>
  );
}

export default SalesPerformanceReport;