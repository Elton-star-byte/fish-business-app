import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import supabase from '../supabaseClient';
import { Pie } from 'react-chartjs-2';
import { Chart as ChartJS, ArcElement, Tooltip, Legend } from 'chart.js';

// Register Chart.js components
ChartJS.register(ArcElement, Tooltip, Legend);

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

function Inventory() {
  const [fishList, setFishList] = useState([]);
  const [sortBy, setSortBy] = useState('time'); // 'time', 'stock', 'totalValue'
  const [partialPayments, setPartialPayments] = useState([]);
  const [paymentAmount, setPaymentAmount] = useState({});
  // Form state for adding stock
  const [fishType, setFishType] = useState('');
  const [supplier, setSupplier] = useState('');
  const [unit, setUnit] = useState('qty'); // 'kg' or 'qty'
  const [stock, setStock] = useState('');
  const [totalStockPrice, setTotalStockPrice] = useState('');
  const [amountPaid, setAmountPaid] = useState('');
  const [pricePerUnit, setPricePerUnit] = useState('');
  // State for dynamic dropdowns from Supabase
  const [fishTypes, setFishTypes] = useState([]);
  const [suppliersList, setSuppliersList] = useState([]);
  // Loading and toast states
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState(null);
  // Chart toggle state
  const [showChart, setShowChart] = useState(false);
  const [chartType, setChartType] = useState('value'); // 'stock' or 'value'
  // Trend state
  const [trends, setTrends] = useState({});
  // Form validation errors
  const [errors, setErrors] = useState({
    fishType: '',
    supplier: '',
    unit: '',
    stock: '',
    totalStockPrice: '',
    amountPaid: '',
  });
  // Table interactivity states
  const [filterFishType, setFilterFishType] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterSupplier, setFilterSupplier] = useState('');
  const [selectedRowId, setSelectedRowId] = useState(null);
  // Last action for undo
  const [lastAction, setLastAction] = useState(null);

  const showToast = (message, type) => {
    setToast({ message, type });
  };

  // Auto-calculate price per unit
  useEffect(() => {
    if (stock && totalStockPrice) {
      const parsedStock = parseFloat(stock);
      const parsedTotalPrice = parseFloat(totalStockPrice);
      if (!isNaN(parsedStock) && parsedStock > 0 && !isNaN(parsedTotalPrice) && parsedTotalPrice > 0) {
        const calculatedPrice = (parsedTotalPrice / parsedStock).toFixed(2);
        setPricePerUnit(calculatedPrice);
      } else {
        setPricePerUnit('');
      }
    } else {
      setPricePerUnit('');
    }
  }, [stock, totalStockPrice]);

  // Pre-fill supplier based on recent fish_type
  useEffect(() => {
    if (fishType && !loading) {
      const fetchRecentSupplier = async () => {
        const { data, error } = await supabase
          .from('fish_inventory')
          .select('supplier')
          .eq('fish_type', fishType)
          .order('created_at', { ascending: false })
          .limit(1)
          .single();
        if (error && error.code !== 'PGRST116') {
          console.error('Error fetching recent supplier:', error);
          showToast(`Failed to fetch recent supplier: ${error.message}`, 'error');
        } else if (data) {
          setSupplier(data.supplier);
        }
      };
      fetchRecentSupplier();
    }
  }, [fishType, loading]);

  // Validate form inputs
  const validateForm = () => {
    const newErrors = {
      fishType: fishType ? '' : 'Fish type is required',
      supplier: supplier ? '' : 'Supplier is required',
      unit: unit ? '' : 'Unit is required',
      stock: stock && parseFloat(stock) > 0 ? '' : 'Stock must be a positive number',
      totalStockPrice: totalStockPrice && parseFloat(totalStockPrice) > 0 ? '' : 'Total price must be a positive number',
      amountPaid: amountPaid && parseFloat(amountPaid) >= 0 ? '' : 'Amount paid must be a non-negative number',
    };
    setErrors(newErrors);
    return Object.values(newErrors).every(error => !error);
  };

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      // Fetch fish types
      const { data: fishData, error: fishError } = await supabase
        .from('fish_types')
        .select('name')
        .order('name', { ascending: true });
      if (fishError) {
        console.error('Error fetching fish types:', fishError);
        showToast(`Failed to fetch fish types: ${fishError.message}`, 'error');
        return;
      }
      setFishTypes(fishData?.map(f => f.name) || []);

      // Fetch suppliers
      const { data: supplierData, error: supplierError } = await supabase
        .from('suppliers')
        .select('name')
        .order('name', { ascending: true });
      if (supplierError) {
        console.error('Error fetching suppliers:', supplierError);
        showToast(`Failed to fetch suppliers: ${supplierError.message}`, 'error');
        return;
      }
      setSuppliersList(supplierData?.map(s => s.name) || []);

      // Fetch fish inventory
      const { data: inventory, error: invError } = await supabase
        .from('fish_inventory')
        .select('*')
        .neq('quantity', 0)
        .order('created_at', { ascending: false });
      if (invError) {
        console.error('Error fetching inventory:', invError);
        showToast(`Failed to fetch inventory: ${invError.message}`, 'error');
        return;
      }
      let sortedInventory = [...(inventory || [])];
      if (sortBy === 'stock') {
        sortedInventory.sort((a, b) => a.quantity - b.quantity);
      } else if (sortBy === 'totalValue') {
        sortedInventory.sort((a, b) => (b.quantity * b.price_per_unit) - (a.quantity * a.price_per_unit));
      }
      setFishList(sortedInventory);

      // Fetch historical inventory data (7 days ago)
      const sevenDaysAgo = new Date();
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
      const { data: historyData, error: historyError } = await supabase
        .from('inventory_history')
        .select('fish_type, unit, quantity')
        .gte('created_at', sevenDaysAgo.toISOString())
        .lte('created_at', new Date(sevenDaysAgo.getTime() + 24 * 60 * 60 * 1000).toISOString())
        .order('created_at', { ascending: false });
      if (historyError) {
        console.error('Error fetching inventory history:', historyError);
        showToast(`Failed to fetch inventory history: ${historyError.message}`, 'error');
        return;
      }

      // Calculate trends
      const trendMap = {};
      sortedInventory.forEach(fish => {
        const key = `${fish.fish_type}_${fish.unit}`;
        const pastRecord = historyData?.find(h => h.fish_type === fish.fish_type && h.unit === fish.unit);
        if (pastRecord) {
          const change = fish.quantity - pastRecord.quantity;
          const percentage = pastRecord.quantity !== 0 ? (change / pastRecord.quantity * 100).toFixed(1) : 0;
          trendMap[key] = { change, percentage };
        } else {
          trendMap[key] = { change: 0, percentage: 0 };
        }
      });
      setTrends(trendMap);

      // Fetch partially paid supplier transactions
      const { data: partials, error: partialError } = await supabase
        .from('partially_paid_transactions')
        .select('id, supplier, item, amount_owed, amount_paid, name, created_at')
        .not('supplier', 'is', null)
        .order('created_at', { ascending: false });
      if (partialError) {
        console.error('Error fetching partial payments:', partialError);
        showToast(`Failed to fetch partial payments: ${partialError.message}`, 'error');
        return;
      }
      setPartialPayments(partials || []);
    } catch (error) {
      console.error('Unexpected error in fetchData:', error);
      showToast('An unexpected error occurred while fetching data', 'error');
    } finally {
      setLoading(false);
    }
  }, [sortBy]);

  useEffect(() => {
    fetchData();

    // Real-time subscriptions
    const fishTypesSubscription = supabase
      .channel('fish_types_changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'fish_types' }, () => {
        fetchData();
      })
      .subscribe();

    const suppliersSubscription = supabase
      .channel('suppliers_changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'suppliers' }, () => {
        fetchData();
      })
      .subscribe();

    const inventorySubscription = supabase
      .channel('inventory_changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'fish_inventory' }, () => {
        fetchData();
      })
      .subscribe();

    const partialsSubscription = supabase
      .channel('partial_payments_changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'partially_paid_transactions' }, () => {
        fetchData();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(fishTypesSubscription);
      supabase.removeChannel(suppliersSubscription);
      supabase.removeChannel(inventorySubscription);
      supabase.removeChannel(partialsSubscription);
    };
  }, [fetchData]);

  const handleAddStock = async (e) => {
    e.preventDefault();
    if (!validateForm()) {
      showToast('Please fix form errors', 'error');
      return;
    }

    setLoading(true);
    const parsedStock = parseFloat(stock);
    const parsedTotalPrice = parseFloat(totalStockPrice);
    const parsedAmountPaid = parseFloat(amountPaid);
    let inventoryAction = null;
    let cashFlowId = null;
    let partialPaymentId = null;
    let historyId = null;

    try {
      // Check if fish_type and unit already exist in fish_inventory
      const { data: existingStock, error: fetchError } = await supabase
        .from('fish_inventory')
        .select('id, quantity, total_stock_price, amount_paid, price_per_unit')
        .eq('fish_type', fishType)
        .eq('unit', unit)
        .single();

      if (fetchError && fetchError.code !== 'PGRST116') {
        console.error('Error checking existing stock:', fetchError);
        showToast(`Failed to check inventory: ${fetchError.message}`, 'error');
        return;
      }

      let newQuantity;
      if (existingStock) {
        // Update existing record
        newQuantity = existingStock.quantity + parsedStock;
        const newTotalStockPrice = existingStock.total_stock_price + parsedTotalPrice;
        const newAmountPaid = existingStock.amount_paid + parsedAmountPaid;
        const newPricePerUnit = newTotalStockPrice / newQuantity;

        const { data, error: updateError } = await supabase
          .from('fish_inventory')
          .update({
            quantity: newQuantity,
            total_stock_price: newTotalStockPrice,
            amount_paid: newAmountPaid,
            price_per_unit: newPricePerUnit,
            created_at: new Date().toISOString(),
            supplier,
          })
          .eq('id', existingStock.id)
          .select()
          .single();

        if (updateError) {
          console.error('Error updating stock in fish_inventory:', updateError);
          showToast(`Failed to update stock: ${updateError.message}`, 'error');
          return;
        }
        inventoryAction = {
          id: existingStock.id,
          wasNew: false,
          previousQuantity: existingStock.quantity,
          previousTotalStockPrice: existingStock.total_stock_price,
          previousAmountPaid: existingStock.amount_paid,
          previousPricePerUnit: existingStock.price_per_unit,
        };
      } else {
        // Insert new record
        newQuantity = parsedStock;
        const newStock = {
          fish_type: fishType,
          supplier,
          unit,
          quantity: parsedStock,
          price_per_unit: parsedTotalPrice / parsedStock,
          total_stock_price: parsedTotalPrice,
          amount_paid: parsedAmountPaid,
          created_at: new Date().toISOString(),
        };

        const { data: insertedStock, error: insertError } = await supabase
          .from('fish_inventory')
          .insert([newStock])
          .select()
          .single();
        if (insertError) {
          console.error('Error adding stock to fish_inventory:', insertError);
          showToast(`Failed to add stock: ${insertError.message}`, 'error');
          return;
        }
        inventoryAction = { id: insertedStock.id, wasNew: true };
      }

      // Log to inventory_history
      const historyEntry = {
        fish_type: fishType,
        unit,
        quantity: newQuantity,
        created_at: new Date().toISOString(),
      };
      const { data: historyData, error: historyError } = await supabase
        .from('inventory_history')
        .insert([historyEntry])
        .select()
        .single();
      if (historyError) {
        console.error('Error logging to inventory_history:', historyError);
        showToast(`Failed to log inventory history: ${historyError.message}`, 'error');
      } else {
        historyId = historyData.id;
      }

      // Insert expense into cash_flow for amount_paid
      if (parsedAmountPaid > 0) {
        const cashFlowEntry = {
          type: 'expense',
          item: `${fishType} Stock Purchase`,
          amount: parsedAmountPaid,
          created_at: new Date().toISOString(),
        };
        const { data: cashData, error: cashFlowError } = await supabase
          .from('cash_flow')
          .insert([cashFlowEntry])
          .select()
          .single();
        if (cashFlowError) {
          console.error('Error adding expense to cash_flow:', cashFlowError);
          showToast(`Failed to record expense: ${cashFlowError.message}`, 'error');
        } else {
          cashFlowId = cashData.id;
        }
      }

      // Insert partial payment if amount_paid < total_stock_price
      if (parsedAmountPaid < parsedTotalPrice) {
        const partialPayment = {
          item: `${fishType} Stock`,
          amount_owed: parsedTotalPrice - parsedAmountPaid,
          amount_paid: parsedAmountPaid,
          name: supplier,
          supplier,
          created_at: new Date().toISOString(),
        };
        const { data: partialData, error: partialError } = await supabase
          .from('partially_paid_transactions')
          .insert([partialPayment])
          .select()
          .single();
        if (partialError) {
          console.error('Error adding partial payment:', partialError);
          showToast(`Failed to add partial payment: ${partialError.message}`, 'error');
        } else {
          partialPaymentId = partialData.id;
        }
      }

      // Store last action for undo
      setLastAction({
        inventory: {
          fishType,
          unit,
          stock: parsedStock,
          totalStockPrice: parsedTotalPrice,
          amountPaid: parsedAmountPaid,
          ...inventoryAction,
        },
        cashFlowId,
        partialPaymentId,
        historyId,
      });

      await fetchData();
      showToast('Stock added successfully!', 'success');
      setFishType('');
      setSupplier('');
      setUnit('qty');
      setStock('');
      setTotalStockPrice('');
      setAmountPaid('');
      setPricePerUnit('');
      setErrors({
        fishType: '',
        supplier: '',
        unit: '',
        stock: '',
        totalStockPrice: '',
        amountPaid: '',
      });
    } catch (error) {
      console.error('Unexpected error in handleAddStock:', error);
      showToast('An unexpected error occurred while adding stock', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleUndo = async () => {
    if (!lastAction) {
      showToast('No action to undo', 'error');
      return;
    }

    setLoading(true);
    try {
      // Delete or revert inventory changes
      if (lastAction.inventory.wasNew) {
        const { error: deleteError } = await supabase
          .from('fish_inventory')
          .delete()
          .eq('id', lastAction.inventory.id);
        if (deleteError) {
          console.error('Error deleting inventory:', deleteError);
          showToast(`Failed to undo inventory: ${deleteError.message}`, 'error');
          return;
        }
      } else {
        const { error: updateError } = await supabase
          .from('fish_inventory')
          .update({
            quantity: lastAction.inventory.previousQuantity,
            total_stock_price: lastAction.inventory.previousTotalStockPrice,
            amount_paid: lastAction.inventory.previousAmountPaid,
            price_per_unit: lastAction.inventory.previousPricePerUnit,
            created_at: new Date().toISOString(),
          })
          .eq('id', lastAction.inventory.id);
        if (updateError) {
          console.error('Error reverting inventory:', updateError);
          showToast(`Failed to revert inventory: ${updateError.message}`, 'error');
          return;
        }
      }

      // Delete cash flow entry if exists
      if (lastAction.cashFlowId) {
        const { error: cashFlowError } = await supabase
          .from('cash_flow')
          .delete()
          .eq('id', lastAction.cashFlowId);
        if (cashFlowError) {
          console.error('Error deleting cash flow:', cashFlowError);
          showToast(`Failed to undo cash flow: ${cashFlowError.message}`, 'error');
          return;
        }
      }

      // Delete partial payment if exists
      if (lastAction.partialPaymentId) {
        const { error: partialError } = await supabase
          .from('partially_paid_transactions')
          .delete()
          .eq('id', lastAction.partialPaymentId);
        if (partialError) {
          console.error('Error deleting partial payment:', partialError);
          showToast(`Failed to undo partial payment: ${partialError.message}`, 'error');
          return;
        }
      }

      // Delete inventory history entry if exists
      if (lastAction.historyId) {
        const { error: historyError } = await supabase
          .from('inventory_history')
          .delete()
          .eq('id', lastAction.historyId);
        if (historyError) {
          console.error('Error deleting inventory history:', historyError);
          showToast(`Failed to undo inventory history: ${historyError.message}`, 'error');
          return;
        }
      }

      setLastAction(null);
      await fetchData();
      showToast('Stock addition undone successfully!', 'success');
    } catch (error) {
      console.error('Unexpected error in handleUndo:', error);
      showToast('An unexpected error occurred while undoing action', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleAddPayment = async (id) => {
    const amountToAdd = parseFloat(paymentAmount[id] || 0);
    if (!amountToAdd || amountToAdd <= 0) {
      showToast('Please enter a valid payment amount', 'error');
      return;
    }

    try {
      const { data, error } = await supabase
        .from('partially_paid_transactions')
        .select('amount_paid, amount_owed, item, supplier')
        .eq('id', id)
        .single();

      if (error) {
        console.error('Error fetching transaction:', error);
        showToast(`Failed to fetch transaction: ${error.message}`, 'error');
        return;
      }

      const newAmountPaid = data.amount_paid + amountToAdd;
      const newAmountOwed = data.amount_owed - amountToAdd;

      if (newAmountOwed < 0) {
        showToast('Payment exceeds amount owed', 'error');
        return;
      }

      const cashFlowEntry = {
        type: 'expense',
        item: `${data.item} Payment`, // Standardized to include 'Stock' from partial payment item
        amount: amountToAdd,
        created_at: new Date().toISOString(),
      };
      const { error: cashFlowError } = await supabase
        .from('cash_flow')
        .insert([cashFlowEntry]);
      if (cashFlowError) {
        console.error('Error adding expense to cash_flow:', cashFlowError);
        showToast(`Failed to record expense: ${cashFlowError.message}`, 'error');
      }

      if (newAmountOwed === 0) {
        const { error: deleteError } = await supabase
          .from('partially_paid_transactions')
          .delete()
          .eq('id', id);

        if (deleteError) {
          console.error('Error deleting fully paid transaction:', deleteError);
          showToast(`Failed to delete transaction: ${deleteError.message}`, 'error');
          return;
        }
      } else {
        const { error: updateError } = await supabase
          .from('partially_paid_transactions')
          .update({ amount_paid: newAmountPaid, amount_owed: newAmountOwed })
          .eq('id', id);

        if (updateError) {
          console.error('Error updating payment:', updateError);
          showToast(`Failed to update payment: ${updateError.message}`, 'error');
          return;
        }
      }

      setPaymentAmount({ ...paymentAmount, [id]: '' });
      await fetchData();
      showToast('Payment added successfully!', 'success');
    } catch (error) {
      console.error('Unexpected error in handleAddPayment:', error);
      showToast('An unexpected error occurred while adding payment', 'error');
    }
  };

  const getStatusClass = (quantity) => {
    if (quantity < 5) {
      return 'bg-red-500 text-white px-2 py-1 rounded';
    }
    return 'bg-green-500 text-white px-2 py-1 rounded';
  };

  const getTrendIndicator = (fish) => {
    const key = `${fish.fish_type}_${fish.unit}`;
    const trend = trends[key];
    if (!trend || trend.change === 0) {
      return <span className="text-gray-500">—</span>;
    }
    const isPositive = trend.change > 0;
    return (
      <span className={isPositive ? 'text-green-500' : 'text-red-500'}>
        {isPositive ? '↑' : '↓'} {Math.abs(trend.percentage)}%
      </span>
    );
  };

  // Filter fishList based on searchQuery and filterFishType
  const filteredFishList = fishList.filter(fish => {
    const matchesSearch = fish.fish_type.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesFilter = !filterFishType || fish.fish_type === filterFishType;
    return matchesSearch && matchesFilter;
  });

  // Filter partialPayments based on filterSupplier
  const filteredPartialPayments = partialPayments.filter(txn =>
    filterSupplier
      ? txn.supplier.toLowerCase().includes(filterSupplier.toLowerCase())
      : true
  );

  // Calculate count of unique suppliers and total amount owed based on filtered payments
  const uniqueSuppliersCount = [...new Set(filteredPartialPayments.map(txn => txn.supplier))].length;
  const totalAmountOwed = filteredPartialPayments.reduce((sum, txn) => sum + parseFloat(txn.amount_owed), 0).toFixed(2);

  // Define vibrant colors for pie chart
  const chartColors = [
    '#FF6B6B', // Red
    '#4ECDC4', // Teal
    '#45B7D1', // Blue
    '#96CEB4', // Green
    '#FFEEAD', // Yellow
    '#D4A5A5', // Pink
    '#9B59B6', // Purple
  ];

  // Pie chart data
  const chartData = {
    labels: fishList.map(fish => fish.fish_type),
    datasets: [
      {
        data: fishList.map(fish => chartType === 'stock' ? fish.quantity : fish.quantity * fish.price_per_unit),
        backgroundColor: fishList.map((fish, index) =>
          filterFishType && fish.fish_type !== filterFishType
            ? chartColors[index % chartColors.length].replace('1)', '0.3)')
            : chartColors[index % chartColors.length]
        ),
        borderColor: ['#FFFFFF'],
        borderWidth: 1,
      },
    ],
  };

  // Pie chart options
  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: 'top',
        onClick: (e, legendItem) => {
          const selectedFishType = legendItem.text;
          setFilterFishType(prev => (prev === selectedFishType ? '' : selectedFishType));
        },
      },
      title: {
        display: true,
        text: chartType === 'stock' ? 'Stock Quantity by Fish Type' : 'Inventory Value by Fish Type',
        font: { size: 16 },
      },
      tooltip: {
        callbacks: {
          label: (context) => {
            const value = context.raw;
            if (chartType === 'stock') {
              const fish = fishList[context.dataIndex];
              return `${context.label}: ${value} ${fish.unit || 'units'}`;
            }
            return `${context.label}: TZS ${value.toLocaleString('en-TZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
          },
        },
      },
    },
  };

  const handleClearForm = () => {
    setFishType('');
    setSupplier('');
    setUnit('qty');
    setStock('');
    setTotalStockPrice('');
    setAmountPaid('');
    setPricePerUnit('');
    setErrors({
      fishType: '',
      supplier: '',
      unit: '',
      stock: '',
      totalStockPrice: '',
      amountPaid: '',
    });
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

      <h2 className="text-3xl font-bold text-secondary mb-4">Inventory</h2>

      {/* Two-column layout for Add Form and Fish Stock Table */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        {/* Left Card: Add New Stock Form */}
        <motion.div
          initial={{ scale: 0.9 }}
          animate={{ scale: 1 }}
          className="p-6 bg-gray-50 rounded-lg shadow border"
        >
          <h3 className="text-2xl font-bold text-secondary mb-4">Add New Stock</h3>
          <form onSubmit={handleAddStock}>
            <div className="mb-4">
              <label className="block text-secondary mb-2">Fish Type</label>
              {loading ? (
                <div className="flex justify-center items-center h-10">
                  <svg className="animate-spin h-5 w-5 text-gray-500" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
                  </svg>
                </div>
              ) : (
                <select
                  value={fishType}
                  onChange={(e) => {
                    setFishType(e.target.value);
                    setErrors({ ...errors, fishType: e.target.value ? '' : 'Fish type is required' });
                  }}
                  className={`w-full p-2 border rounded ${errors.fishType ? 'border-red-500' : 'border-gray-300'}`}
                  required
                >
                  <option value="">Select Fish Type</option>
                  {fishTypes.map((type) => (
                    <option key={type} value={type}>{type}</option>
                  ))}
                </select>
              )}
              {errors.fishType && <p className="text-red-500 text-sm mt-1">{errors.fishType}</p>}
            </div>
            <div className="mb-4">
              <label className="block text-secondary mb-2">Supplier</label>
              {loading ? (
                <div className="flex justify-center items-center h-10">
                  <svg className="animate-spin h-5 w-5 text-gray-500" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
                  </svg>
                </div>
              ) : (
                <select
                  value={supplier}
                  onChange={(e) => {
                    setSupplier(e.target.value);
                    setErrors({ ...errors, supplier: e.target.value ? '' : 'Supplier is required' });
                  }}
                  className={`w-full p-2 border rounded ${errors.supplier ? 'border-red-500' : 'border-gray-300'}`}
                  required
                >
                  <option value="">Select Supplier</option>
                  {suppliersList.map((sup) => (
                    <option key={sup} value={sup}>{sup}</option>
                  ))}
                </select>
              )}
              {errors.supplier && <p className="text-red-500 text-sm mt-1">{errors.supplier}</p>}
            </div>
            <div className="mb-4">
              <label className="block text-secondary mb-2">Unit</label>
              <div className="flex gap-4">
                <label className="flex items-center">
                  <input
                    type="radio"
                    value="qty"
                    checked={unit === 'qty'}
                    onChange={(e) => {
                      setUnit(e.target.value);
                      setErrors({ ...errors, unit: e.target.value ? '' : 'Unit is required' });
                    }}
                    className="mr-2"
                    disabled={loading}
                  />
                  Qty
                </label>
                <label className="flex items-center">
                  <input
                    type="radio"
                    value="kg"
                    checked={unit === 'kg'}
                    onChange={(e) => {
                      setUnit(e.target.value);
                      setErrors({ ...errors, unit: e.target.value ? '' : 'Unit is required' });
                    }}
                    className="mr-2"
                    disabled={loading}
                  />
                  Kg
                </label>
              </div>
              {errors.unit && <p className="text-red-500 text-sm mt-1">{errors.unit}</p>}
            </div>
            <div className="mb-4">
              <label className="block text-secondary mb-2">Stock</label>
              <input
                type="number"
                placeholder="Enter stock amount"
                value={stock}
                onChange={(e) => {
                  setStock(e.target.value);
                  setErrors({ ...errors, stock: e.target.value && parseFloat(e.target.value) > 0 ? '' : 'Stock must be a positive number' });
                }}
                className={`w-full p-2 border rounded ${errors.stock ? 'border-red-500' : 'border-gray-300'}`}
                required
                disabled={loading}
              />
              {errors.stock && <p className="text-red-500 text-sm mt-1">{errors.stock}</p>}
            </div>
            <div className="mb-4">
              <label className="block text-secondary mb-2">Total Stock Price (TZS)</label>
              <input
                type="number"
                placeholder="Enter total price"
                value={totalStockPrice}
                onChange={(e) => {
                  setTotalStockPrice(e.target.value);
                  setErrors({ ...errors, totalStockPrice: e.target.value && parseFloat(e.target.value) > 0 ? '' : 'Total price must be a positive number' });
                }}
                className={`w-full p-2 border rounded ${errors.totalStockPrice ? 'border-red-500' : 'border-gray-300'}`}
                step="0.01"
                required
                disabled={loading}
              />
              {errors.totalStockPrice && <p className="text-red-500 text-sm mt-1">{errors.totalStockPrice}</p>}
            </div>
            <div className="mb-4">
              <label className="block text-secondary mb-2">Price Per Unit (TZS)</label>
              <input
                type="text"
                value={pricePerUnit ? `TZS ${parseFloat(pricePerUnit).toLocaleString('en-TZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : ''}
                className="w-full p-2 border rounded bg-gray-100"
                disabled
              />
            </div>
            <div className="mb-4">
              <label className="block text-secondary mb-2">Amount Paid (TZS)</label>
              <input
                type="number"
                placeholder="Enter amount paid"
                value={amountPaid}
                onChange={(e) => {
                  setAmountPaid(e.target.value);
                  setErrors({ ...errors, amountPaid: e.target.value && parseFloat(e.target.value) >= 0 ? '' : 'Amount paid must be a non-negative number' });
                }}
                className={`w-full p-2 border rounded ${errors.amountPaid ? 'border-red-500' : 'border-gray-300'}`}
                step="0.01"
                required
                disabled={loading}
              />
              {errors.amountPaid && <p className="text-red-500 text-sm mt-1">{errors.amountPaid}</p>}
            </div>
            <div className="flex gap-4">
              <button
                type="submit"
                className={`flex-1 p-2 rounded text-white transition ${loading ? 'bg-gray-400 cursor-not-allowed' : 'bg-primary hover:bg-red-600'}`}
                disabled={loading}
              >
                {loading ? (
                  <div className="flex justify-center items-center">
                    <svg className="animate-spin h-5 w-5 text-white mr-2" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
                    </svg>
                    Adding Stock...
                  </div>
                ) : (
                  'Add Stock'
                )}
              </button>
              <button
                type="button"
                onClick={handleClearForm}
                className="flex-1 p-2 rounded text-white bg-gray-500 hover:bg-gray-600 transition"
                disabled={loading}
              >
                Clear Form
              </button>
              {lastAction && (
                <button
                  type="button"
                  onClick={handleUndo}
                  className={`flex-1 p-2 rounded text-white transition ${loading ? 'bg-gray-400 cursor-not-allowed' : 'bg-red-500 hover:bg-red-600'}`}
                  disabled={loading}
                >
                  {loading ? (
                    <div className="flex justify-center items-center">
                      <svg className="animate-spin h-5 w-5 text-white mr-2" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
                      </svg>
                      Undoing...
                    </div>
                  ) : (
                    'Undo Last Action'
                  )}
                </button>
              )}
            </div>
          </form>
        </motion.div>

        {/* Right Card: Fish Stock Table with Pie Chart */}
        <motion.div
          initial={{ scale: 0.9 }}
          animate={{ scale: 1 }}
          className="p-6 bg-gray-50 rounded-lg shadow border"
        >
          <div className="flex justify-between items-center mb-4">
            <h3 className="text-2xl font-bold text-secondary">Fish Stock</h3>
            <div className="flex gap-2">
              <button
                onClick={() => setShowChart(!showChart)}
                className="p-2 bg-primary text-white rounded hover:bg-red-600 transition"
              >
                {showChart ? 'Hide Chart' : 'Show Chart'}
              </button>
              {loading ? (
                <div className="flex justify-center items-center h-10 w-32">
                  <svg className="animate-spin h-5 w-5 text-gray-500" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
                  </svg>
                </div>
              ) : (
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  className="p-2 border rounded"
                >
                  <option value="time">Arrange by Time</option>
                  <option value="stock">Arrange by Stock</option>
                  <option value="totalValue">Arrange by Total Value</option>
                </select>
              )}
            </div>
          </div>
          <div className="mb-4 flex gap-2 items-center">
            <input
              type="text"
              placeholder="Search by fish type..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="p-2 border rounded w-full"
              disabled={loading}
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="p-2 bg-gray-500 text-white rounded hover:bg-gray-600 transition"
                disabled={loading}
              >
                Clear
              </button>
            )}
            {filterFishType && (
              <button
                onClick={() => setFilterFishType('')}
                className="p-2 bg-gray-500 text-white rounded hover:bg-gray-600 transition"
                disabled={loading}
              >
                Clear Filter
              </button>
            )}
          </div>
          <AnimatePresence>
            {showChart && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.3 }}
                className="mb-6"
                style={{ height: loading ? '150px' : '300px' }}
              >
                {loading ? (
                  <div className="flex justify-center items-center h-full">
                    <svg className="animate-spin h-8 w-8 text-primary" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
                    </svg>
                  </div>
                ) : fishList.length > 0 ? (
                  <div>
                    <div className="mb-4">
                      <select
                        value={chartType}
                        onChange={(e) => setChartType(e.target.value)}
                        className="p-2 border rounded"
                      >
                        <option value="stock">Stock Quantity</option>
                        <option value="value">Stock Value</option>
                      </select>
                    </div>
                    <div style={{ height: '260px' }}>
                      <Pie data={chartData} options={chartOptions} />
                    </div>
                  </div>
                ) : (
                  <p className="text-gray-600 text-center">No data to display in chart.</p>
                )}
              </motion.div>
            )}
          </AnimatePresence>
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
                  <th className="p-2 text-left">Fish Name</th>
                  <th className="p-2 text-left">Status</th>
                  <th className="p-2 text-left">Trend (7d)</th>
                  <th className="p-2 text-left">Stock</th>
                  <th className="p-2 text-left">Avg. Purchase Price/Unit</th>
                  <th className="p-2 text-left">Total Value</th>
                </tr>
              </thead>
              <tbody>
                {filteredFishList.map((fish) => (
                  <motion.tr
                    key={fish.id}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className={`border-b cursor-pointer hover:bg-gray-50 ${selectedRowId === fish.id ? 'bg-gray-100' : ''}`}
                    onClick={() => setSelectedRowId(prev => (prev === fish.id ? null : fish.id))}
                  >
                    <td className="p-2">{fish.fish_type}</td>
                    <td className="p-2">
                      <span className={getStatusClass(fish.quantity)}>
                        {fish.quantity < 5 ? 'Low Stock' : 'High Stock'}
                      </span>
                    </td>
                    <td className="p-2">{getTrendIndicator(fish)}</td>
                    <td className="p-2">{fish.quantity} {fish.unit || 'units'}</td>
                    <td className="p-2">TZS {fish.price_per_unit.toLocaleString('en-TZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                    <td className="p-2">TZS {(fish.quantity * fish.price_per_unit).toLocaleString('en-TZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
          )}
          {filteredFishList.length === 0 && !loading && <p className="text-gray-600 mt-4">No fish stock found matching your criteria.</p>}
        </motion.div>
      </div>

      {/* Bottom Card: Partially Paid Supplier Transactions Table */}
      <motion.div
        initial={{ scale: 0.9 }}
        animate={{ scale: 1 }}
        className="p-6 bg-gray-50 rounded-lg shadow border"
      >
        <h3 className="text-2xl font-bold text-secondary mb-2">Partially Paid Supplier Transactions</h3>
        <div className="mb-4">
          <p className="text-secondary">
            Total Suppliers: {uniqueSuppliersCount}
          </p>
          <p className="text-secondary">
            Total Amount Owed: TZS{" "}
            {parseFloat(totalAmountOwed).toLocaleString("en-TZ", {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}
          </p>
        </div>
        <div className="mb-4">
          <label className="block text-secondary mb-2">
            Filter by Supplier
          </label>
          <input
            type="text"
            placeholder="Enter supplier name"
            value={filterSupplier}
            onChange={(e) => setFilterSupplier(e.target.value)}
            className="w-full sm:w-1/2 p-2 border rounded"
            disabled={loading}
          />
        </div>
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
                <th className="p-2 text-left">Supplier</th>
                <th className="p-2 text-left">Item</th>
                <th className="p-2 text-left">Amount Owed</th>
                <th className="p-2 text-left">Amount Paid</th>
                <th className="p-2 text-left">Add Payment</th>
              </tr>
            </thead>
            <tbody>
              {filteredPartialPayments.map((txn) => (
                <motion.tr
                  key={txn.id}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="border-b"
                >
                  <td className="p-2">{txn.supplier}</td>
                  <td className="p-2">{txn.item}</td>
                  <td className="p-2">TZS {txn.amount_owed.toLocaleString('en-TZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                  <td className="p-2">TZS {txn.amount_paid.toLocaleString('en-TZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                  <td className="p-2">
                    <input
                      type="number"
                      placeholder="Payment"
                      value={paymentAmount[txn.id] || ''}
                      onChange={(e) => setPaymentAmount({ ...paymentAmount, [txn.id]: e.target.value })}
                      className="p-1 border rounded w-24 mr-2"
                      step="0.01"
                      disabled={loading}
                    />
                    <button
                      onClick={() => handleAddPayment(txn.id)}
                      className={`p-1 rounded text-white transition ${loading ? 'bg-gray-400 cursor-not-allowed' : 'bg-primary hover:bg-red-600'}`}
                      disabled={loading}
                    >
                      {loading ? (
                        <div className="flex justify-center items-center">
                          <svg className="animate-spin h-5 w-5 text-white" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
                          </svg>
                        </div>
                      ) : (
                        'Add Payment'
                      )}
                    </button>
                  </td>
                </motion.tr>
              ))}
            </tbody>
          </table>
        )}
        {filteredPartialPayments.length === 0 && !loading && <p className="text-gray-600 mt-4">No partially paid supplier transactions found.</p>}
      </motion.div>
    </motion.div>
  );
}

export default Inventory;