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

function SupplierPerformanceReport() {
  const [supplierData, setSupplierData] = useState([]);
  const [chartData, setChartData] = useState({ labels: [], datasets: [] });
  const [filterStartDate, setFilterStartDate] = useState('');
  const [filterEndDate, setFilterEndDate] = useState('');
  const [filterSupplier, setFilterSupplier] = useState('');
  const [filterFishType, setFilterFishType] = useState('');
  const [sortColumn, setSortColumn] = useState('totalCost');
  const [sortDirection, setSortDirection] = useState('desc');
  const [suppliers, setSuppliers] = useState([]);
  const [fishTypes, setFishTypes] = useState([]);
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState(null);

  const showToast = (message, type) => {
    setToast({ message, type });
  };

  const fetchSupplierData = useCallback(async () => {
    setLoading(true);
    try {
      // Fetch inventory data
      const { data: inventory, error: invError } = await supabaseClient
        .from('fish_inventory')
        .select('fish_type, supplier, quantity, price_per_unit, total_stock_price, created_at')
        .order('created_at', { ascending: false });
      if (invError) {
        console.error('Error fetching inventory:', invError);
        showToast(`Failed to fetch inventory: ${invError.message}`, 'error');
        return;
      }

      // Fetch partially paid transactions
      const { data: partialPayments, error: partialError } = await supabaseClient
        .from('partially_paid_transactions')
        .select('id, supplier, amount_owed, amount_paid, created_at')
        .not('supplier', 'is', null);
      if (partialError) {
        console.error('Error fetching partial payments:', partialError);
        showToast(`Failed to fetch partial payments: ${partialError.message}`, 'error');
        return;
      }

      // Process supplier data
      const suppliersSet = new Set(inventory.map(item => item.supplier).filter(s => s));
      const uniqueSuppliers = [...suppliersSet];
      const fishTypesSet = new Set(inventory.map(item => item.fish_type));
      const uniqueFishTypes = [...fishTypesSet];

      const supplierMetrics = uniqueSuppliers.map(supplier => {
        const supplierInventory = inventory.filter(item => item.supplier === supplier);
        const totalQuantity = supplierInventory.reduce((sum, item) => sum + (item.quantity || 0), 0);
        const totalCost = supplierInventory.reduce((sum, item) => sum + (item.total_stock_price || 0), 0);
        const avgPricePerUnit = totalQuantity > 0 ? totalCost / totalQuantity : 0;
        const purchaseFrequency = supplierInventory.length;
        const outstandingPayments = partialPayments
          .filter(payment => payment.supplier === supplier)
          .reduce((sum, payment) => sum + (payment.amount_owed || 0), 0);

        return {
          supplier,
          totalQuantity,
          totalCost,
          avgPricePerUnit,
          purchaseFrequency,
          outstandingPayments,
        };
      });

      // Apply filters
      let filteredSuppliers = supplierMetrics;
      if (filterSupplier) {
        filteredSuppliers = filteredSuppliers.filter(s => s.supplier === filterSupplier);
      }
      if (filterFishType) {
        filteredSuppliers = filteredSuppliers.filter(s => {
          const supplierInventory = inventory.filter(item => item.supplier === s.supplier && item.fish_type === filterFishType);
          return supplierInventory.length > 0;
        });
      }
      if (filterStartDate && filterEndDate) {
        filteredSuppliers = filteredSuppliers.filter(s => {
          const supplierInventory = inventory.filter(item => 
            item.supplier === s.supplier &&
            new Date(item.created_at).toLocaleDateString('en-CA') >= filterStartDate &&
            new Date(item.created_at).toLocaleDateString('en-CA') <= filterEndDate
          );
          return supplierInventory.length > 0;
        });
      }

      // Apply sorting
      filteredSuppliers.sort((a, b) => {
        const aValue = a[sortColumn];
        const bValue = b[sortColumn];
        if (sortColumn === 'supplier') {
          return sortDirection === 'asc' ? aValue.localeCompare(bValue) : bValue.localeCompare(aValue);
        }
        return sortDirection === 'asc' ? aValue - bValue : bValue - aValue;
      });

      setSupplierData(filteredSuppliers);
      setSuppliers(uniqueSuppliers);
      setFishTypes(uniqueFishTypes);

      // Prepare chart data for total purchase value by supplier
      const chartLabels = filteredSuppliers.map(s => s.supplier);
      const chartValues = filteredSuppliers.map(s => s.totalCost);

      setChartData({
        labels: chartLabels,
        datasets: [
          {
            label: 'Total Purchase Value (TZS)',
            data: chartValues,
            backgroundColor: '#4ECDC4',
            borderColor: '#4ECDC4',
            borderWidth: 1,
          },
        ],
      });
    } catch (error) {
      console.error('Unexpected error in fetchSupplierData:', error);
      showToast('An unexpected error occurred while fetching data', 'error');
    } finally {
      setLoading(false);
    }
  }, [filterStartDate, filterEndDate, filterSupplier, filterFishType, sortColumn, sortDirection]);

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
    const headers = ['Supplier,Total Quantity Purchased,Total Cost (TZS),Avg Price/Unit (TZS),Purchase Frequency,Outstanding Payments (TZS)'];
    const rows = supplierData.map(s => 
      `${s.supplier},${s.totalQuantity},${s.totalCost.toLocaleString('en-TZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 })},${s.avgPricePerUnit.toLocaleString('en-TZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 })},${s.purchaseFrequency},${s.outstandingPayments.toLocaleString('en-TZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    );
    const csvContent = [headers, ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    saveAs(blob, 'supplier_performance.csv');
    showToast('CSV exported successfully!', 'success');
  };

  // Chart options
  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { position: 'top' },
      title: { display: true, text: 'Total Purchase Value by Supplier', font: { size: 16 } },
      tooltip: {
        callbacks: {
          label: (context) => `TZS ${context.raw.toLocaleString('en-TZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
        },
      },
    },
    scales: {
      y: { beginAtZero: true, title: { display: true, text: 'Total Cost (TZS)' } },
      x: { title: { display: true, text: 'Supplier' } },
    },
  };

  useEffect(() => {
    fetchSupplierData();

    // Real-time subscriptions
    const inventorySubscription = supabaseClient
      .channel('fish_inventory_changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'fish_inventory' }, fetchSupplierData)
      .subscribe();

    const partialPaymentsSubscription = supabaseClient
      .channel('partial_payments_changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'partially_paid_transactions' }, fetchSupplierData)
      .subscribe();

    return () => {
      supabaseClient.removeChannel(inventorySubscription);
      supabaseClient.removeChannel(partialPaymentsSubscription);
    };
  }, [fetchSupplierData]);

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

      <h2 className="text-3xl font-bold text-secondary mb-6">Supplier Performance Report</h2>

      {/* Filters */}
      <motion.div
        initial={{ scale: 0.9 }}
        animate={{ scale: 1 }}
        className="p-6 bg-gray-50 rounded-lg shadow border mb-6"
      >
        <h3 className="text-2xl font-semibold text-secondary mb-4">Filter Suppliers</h3>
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
            <label className="block text-secondary mb-2">Supplier</label>
            <select
              value={filterSupplier}
              onChange={(e) => setFilterSupplier(e.target.value)}
              className="w-full p-2 border rounded"
              disabled={loading}
            >
              <option value="">All Suppliers</option>
              {suppliers.map(supplier => (
                <option key={supplier} value={supplier}>{supplier}</option>
              ))}
            </select>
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
        <h3 className="text-2xl font-semibold text-secondary mb-4">Total Purchase Value by Supplier</h3>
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

      {/* Supplier Table */}
      <motion.div
        initial={{ scale: 0.9 }}
        animate={{ scale: 1 }}
        className="p-6 bg-gray-50 rounded-lg shadow border"
      >
        <h3 className="text-2xl font-semibold text-secondary mb-4">Supplier Details</h3>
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
                <th className="p-2 text-left cursor-pointer" onClick={() => handleSort('supplier')}>
                  Supplier {sortColumn === 'supplier' && (sortDirection === 'asc' ? '↑' : '↓')}
                </th>
                <th className="p-2 text-left cursor-pointer" onClick={() => handleSort('totalQuantity')}>
                  Total Quantity Purchased {sortColumn === 'totalQuantity' && (sortDirection === 'asc' ? '↑' : '↓')}
                </th>
                <th className="p-2 text-left cursor-pointer" onClick={() => handleSort('totalCost')}>
                  Total Cost (TZS) {sortColumn === 'totalCost' && (sortDirection === 'asc' ? '↑' : '↓')}
                </th>
                <th className="p-2 text-left cursor-pointer" onClick={() => handleSort('avgPricePerUnit')}>
                  Avg Price/Unit (TZS) {sortColumn === 'avgPricePerUnit' && (sortDirection === 'asc' ? '↑' : '↓')}
                </th>
                <th className="p-2 text-left cursor-pointer" onClick={() => handleSort('purchaseFrequency')}>
                  Purchase Frequency {sortColumn === 'purchaseFrequency' && (sortDirection === 'asc' ? '↑' : '↓')}
                </th>
                <th className="p-2 text-left cursor-pointer" onClick={() => handleSort('outstandingPayments')}>
                  Outstanding Payments (TZS) {sortColumn === 'outstandingPayments' && (sortDirection === 'asc' ? '↑' : '↓')}
                </th>
              </tr>
            </thead>
            <tbody>
              {supplierData.map((supplier, index) => (
                <motion.tr
                  key={index}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="border-b"
                >
                  <td className="p-2">{supplier.supplier}</td>
                  <td className="p-2">{supplier.totalQuantity}</td>
                  <td className="p-2">{supplier.totalCost.toLocaleString('en-TZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                  <td className="p-2">{supplier.avgPricePerUnit.toLocaleString('en-TZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                  <td className="p-2">{supplier.purchaseFrequency}</td>
                  <td className="p-2">{supplier.outstandingPayments.toLocaleString('en-TZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                </motion.tr>
              ))}
            </tbody>
          </table>
        )}
        {supplierData.length === 0 && !loading && <p className="text-gray-600 mt-4">No supplier data found.</p>}
      </motion.div>
    </motion.div>
  );
}

export default SupplierPerformanceReport;