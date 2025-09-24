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

function MovementReport() {
  const [movementData, setMovementData] = useState([]);
  const [chartData, setChartData] = useState({ labels: [], datasets: [] });
  const [filterStartDate, setFilterStartDate] = useState('');
  const [filterEndDate, setFilterEndDate] = useState('');
  const [filterFishType, setFilterFishType] = useState('');
  const [sortColumn, setSortColumn] = useState('netMovement');
  const [sortDirection, setSortDirection] = useState('desc');
  const [fishTypes, setFishTypes] = useState([]);
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState(null);

  const showToast = (message, type) => {
    setToast({ message, type });
  };

  const fetchMovementData = useCallback(async () => {
    setLoading(true);
    try {
      // Fetch inventory data (stock additions)
      const { data: inventory, error: invError } = await supabaseClient
        .from('fish_inventory')
        .select('fish_type, quantity, created_at')
        .order('created_at', { ascending: false });
      if (invError) {
        console.error('Error fetching inventory:', invError);
        showToast(`Failed to fetch inventory: ${invError.message}`, 'error');
        return;
      }

      // Fetch cash flow data (sales, stock reductions)
      const { data: cashFlow, error: cashError } = await supabaseClient
        .from('cash_flow')
        .select('item, quantity, created_at')
        .eq('type', 'income')
        .is('category', null)
        .order('created_at', { ascending: false });
      if (cashError) {
        console.error('Error fetching cash flow:', cashError);
        showToast(`Failed to fetch sales data: ${cashError.message}`, 'error');
        return;
      }

      // Process movement data
      const fishTypesSet = new Set([
        ...inventory.map((item) => item.fish_type),
        ...cashFlow.map((txn) => txn.item.replace(' Sale', '')),
      ]);
      const uniqueFishTypes = [...fishTypesSet];

      const movementByFishType = uniqueFishTypes.map((fishType) => {
        const additions = inventory.filter(
          (item) => item.fish_type === fishType,
        );
        const totalAdded = additions.reduce(
          (sum, item) => sum + (item.quantity || 0),
          0,
        );
        const sales = cashFlow.filter(
          (txn) => txn.item.replace(' Sale', '') === fishType,
        );
        const totalSold = sales.reduce(
          (sum, txn) => sum + (txn.quantity || 0),
          0,
        );
        const netMovement = totalAdded - totalSold;
        const avgStockLevel = (totalAdded + totalSold) / 2 || 1; // Avoid division by zero
        const turnoverRate = totalSold / avgStockLevel;

        return {
          fishType,
          totalAdded,
          totalSold,
          netMovement,
          turnoverRate,
        };
      });

      // Apply filters
      let filteredMovements = movementByFishType;
      if (filterFishType) {
        filteredMovements = filteredMovements.filter(
          (m) => m.fishType === filterFishType,
        );
      }
      if (filterStartDate && filterEndDate) {
        filteredMovements = filteredMovements.filter((m) => {
          const additionsInRange = inventory.filter(
            (item) =>
              item.fish_type === m.fishType &&
              new Date(item.created_at).toLocaleDateString('en-CA') >=
                filterStartDate &&
              new Date(item.created_at).toLocaleDateString('en-CA') <=
                filterEndDate,
          );
          const salesInRange = cashFlow.filter(
            (txn) =>
              txn.item.replace(' Sale', '') === m.fishType &&
              new Date(txn.created_at).toLocaleDateString('en-CA') >=
                filterStartDate &&
              new Date(txn.created_at).toLocaleDateString('en-CA') <=
                filterEndDate,
          );
          return additionsInRange.length > 0 || salesInRange.length > 0;
        });
      }

      // Apply sorting
      filteredMovements.sort((a, b) => {
        const aValue = a[sortColumn];
        const bValue = b[sortColumn];
        if (sortColumn === 'fishType') {
          return sortDirection === 'asc'
            ? aValue.localeCompare(bValue)
            : bValue.localeCompare(aValue);
        }
        return sortDirection === 'asc' ? aValue - bValue : bValue - aValue;
      });

      setMovementData(filteredMovements);
      setFishTypes(uniqueFishTypes);

      // Prepare chart data for stock additions and sales over time
      const days =
        filterStartDate && filterEndDate
          ? getDaysBetweenDates(filterStartDate, filterEndDate)
          : getLast7Days();
      const datasets = [
        {
          label: 'Stock Added',
          data: days.map((day) => {
            const dailyAdditions = inventory.filter(
              (item) =>
                new Date(item.created_at).toLocaleDateString('en-CA') === day,
            );
            return dailyAdditions.reduce(
              (sum, item) => sum + (item.quantity || 0),
              0,
            );
          }),
          borderColor: '#4ECDC4',
          backgroundColor: '#4ECDC4',
          fill: false,
        },
        {
          label: 'Stock Sold',
          data: days.map((day) => {
            const dailySales = cashFlow.filter(
              (txn) =>
                new Date(txn.created_at).toLocaleDateString('en-CA') === day,
            );
            return dailySales.reduce(
              (sum, txn) => sum + (txn.quantity || 0),
              0,
            );
          }),
          borderColor: '#FF6B6B',
          backgroundColor: '#FF6B6B',
          fill: false,
        },
      ];

      setChartData({
        labels: days,
        datasets,
      });
    } catch (error) {
      console.error('Unexpected error in fetchMovementData:', error);
      showToast('An unexpected error occurred while fetching data', 'error');
    } finally {
      setLoading(false);
    }
  }, [
    filterStartDate,
    filterEndDate,
    filterFishType,
    sortColumn,
    sortDirection,
  ]);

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
    const headers = [
      'Fish Type,Total Stock Added,Total Stock Sold,Net Movement,Turnover Rate',
    ];
    const rows = movementData.map(
      (m) =>
        `${m.fishType},${m.totalAdded},${m.totalSold},${m.netMovement},${m.turnoverRate.toFixed(2)}`,
    );
    const csvContent = [headers, ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    saveAs(blob, 'movement_report.csv');
    showToast('CSV exported successfully!', 'success');
  };

  // Chart options
  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { position: 'top' },
      title: {
        display: true,
        text: 'Stock Additions vs. Sales Over Time',
        font: { size: 16 },
      },
      tooltip: {
        callbacks: {
          label: (context) => `${context.dataset.label}: ${context.raw} units`,
        },
      },
    },
    scales: {
      y: {
        beginAtZero: true,
        title: { display: true, text: 'Quantity (Units)' },
      },
      x: { title: { display: true, text: 'Date' } },
    },
  };

  useEffect(() => {
    fetchMovementData();

    // Real-time subscriptions
    const inventorySubscription = supabaseClient
      .channel('fish_inventory_changes')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'fish_inventory' },
        fetchMovementData,
      )
      .subscribe();

    const cashFlowSubscription = supabaseClient
      .channel('cash_flow_changes')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'cash_flow' },
        fetchMovementData,
      )
      .subscribe();

    return () => {
      supabaseClient.removeChannel(inventorySubscription);
      supabaseClient.removeChannel(cashFlowSubscription);
    };
  }, [fetchMovementData]);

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

      <h2 className="text-3xl font-bold text-secondary mb-6">
        Inventory Movement Report
      </h2>

      {/* Filters */}
      <motion.div
        initial={{ scale: 0.9 }}
        animate={{ scale: 1 }}
        className="p-6 bg-gray-50 rounded-lg shadow border mb-6"
      >
        <h3 className="text-2xl font-semibold text-secondary mb-4">
          Filter Movements
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-4">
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
              {fishTypes.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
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
        <h3 className="text-2xl font-semibold text-secondary mb-4">
          Stock Additions vs. Sales Over Time
        </h3>
        {loading ? (
          <div className="flex justify-center items-center h-64">
            <svg
              className="animate-spin h-8 w-8 text-primary"
              viewBox="0 0 24 24"
            >
              <circle
                className="opacity-25"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                strokeWidth="4"
                fill="none"
              />
              <path
                className="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-8v8z"
              />
            </svg>
          </div>
        ) : (
          <div style={{ height: '300px' }}>
            <Line data={chartData} options={chartOptions} />
          </div>
        )}
      </motion.div>

      {/* Movement Table */}
      <motion.div
        initial={{ scale: 0.9 }}
        animate={{ scale: 1 }}
        className="p-6 bg-gray-50 rounded-lg shadow border"
      >
        <h3 className="text-2xl font-semibold text-secondary mb-4">
          Movement Details
        </h3>
        {loading ? (
          <div className="flex justify-center items-center h-32">
            <svg
              className="animate-spin h-8 w-8 text-primary"
              viewBox="0 0 24 24"
            >
              <circle
                className="opacity-25"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                strokeWidth="4"
                fill="none"
              />
              <path
                className="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-8v8z"
              />
            </svg>
          </div>
        ) : (
          <table className="w-full border-collapse">
            <thead>
              <tr className="bg-secondary text-white">
                <th
                  className="p-2 text-left cursor-pointer"
                  onClick={() => handleSort('fishType')}
                >
                  Fish Type{' '}
                  {sortColumn === 'fishType' &&
                    (sortDirection === 'asc' ? '↑' : '↓')}
                </th>
                <th
                  className="p-2 text-left cursor-pointer"
                  onClick={() => handleSort('totalAdded')}
                >
                  Total Stock Added{' '}
                  {sortColumn === 'totalAdded' &&
                    (sortDirection === 'asc' ? '↑' : '↓')}
                </th>
                <th
                  className="p-2 text-left cursor-pointer"
                  onClick={() => handleSort('totalSold')}
                >
                  Total Stock Sold{' '}
                  {sortColumn === 'totalSold' &&
                    (sortDirection === 'asc' ? '↑' : '↓')}
                </th>
                <th
                  className="p-2 text-left cursor-pointer"
                  onClick={() => handleSort('netMovement')}
                >
                  Net Movement{' '}
                  {sortColumn === 'netMovement' &&
                    (sortDirection === 'asc' ? '↑' : '↓')}
                </th>
                <th
                  className="p-2 text-left cursor-pointer"
                  onClick={() => handleSort('turnoverRate')}
                >
                  Turnover Rate{' '}
                  {sortColumn === 'turnoverRate' &&
                    (sortDirection === 'asc' ? '↑' : '↓')}
                </th>
              </tr>
            </thead>
            <tbody>
              {movementData.map((movement, index) => (
                <motion.tr
                  key={index}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="border-b"
                >
                  <td className="p-2">{movement.fishType}</td>
                  <td className="p-2">{movement.totalAdded}</td>
                  <td className="p-2">{movement.totalSold}</td>
                  <td className="p-2">{movement.netMovement}</td>
                  <td className="p-2">{movement.turnoverRate.toFixed(2)}</td>
                </motion.tr>
              ))}
            </tbody>
          </table>
        )}
        {movementData.length === 0 && !loading && (
          <p className="text-gray-600 mt-4">No movement data found.</p>
        )}
      </motion.div>
    </motion.div>
  );
}

export default MovementReport;