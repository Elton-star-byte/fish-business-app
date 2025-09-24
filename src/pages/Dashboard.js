import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import supabase from '../supabaseClient';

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

function Dashboard() {
  const [runningCapital, setRunningCapital] = useState(0);
  const [cashInHand, setCashInHand] = useState(0);
  const [totalInventoryValue, setTotalInventoryValue] = useState(0);
  const [dailyRevenue, setDailyRevenue] = useState(0);
  const [dailyNetProfit, setDailyNetProfit] = useState(0);
  const [recentTransactions, setRecentTransactions] = useState([]);
  const [partialPayments, setPartialPayments] = useState([]);
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState(null);

  const showToast = (message, type) => {
    setToast({ message, type });
  };

  useEffect(() => {
    const fetchMetrics = async () => {
      setLoading(true);
      try {
        // Fetch cash flow with customer, item, quantity, and category for description
        const { data: cashFlow, error: cashError } = await supabase
          .from('cash_flow')
          .select('id, amount, type, customer, item, category, description, created_at, quantity')
          .order('created_at', { ascending: false });
        if (cashError) {
          console.error('Error fetching cash flow:', cashError);
          showToast(`Failed to fetch cash flow: ${cashError.message}`, 'error');
          return;
        }
        console.log('Fetched cashFlow:', cashFlow);

        // Fetch partially paid transactions to identify supplier-related expenses
        const { data: partials, error: partialError } = await supabase
          .from('partially_paid_transactions')
          .select('id, item, amount_owed, amount_paid, name, supplier, created_at')
          .order('created_at', { ascending: false });
        if (partialError) {
          console.error('Error fetching partial payments:', partialError);
          showToast(`Failed to fetch partial payments: ${partialError.message}`, 'error');
          return;
        }

        // Fetch inventory for purchase prices and total inventory value
        const { data: inventory, error: invError } = await supabase
          .from('fish_inventory')
          .select('fish_type, quantity, price_per_unit');
        if (invError) {
          console.error('Error fetching inventory:', invError);
          showToast(`Failed to fetch inventory: ${invError.message}`, 'error');
          return;
        }
        console.log('Fetched inventory:', inventory);

        // Process transactions to include custom descriptions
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

        // Adjust for EAT (UTC+3): Get today in local time
        const today = new Date().toLocaleDateString('en-CA'); // e.g., '2025-09-21'
        console.log('Today (local date, EAT):', today);

        const totalIncome = cashFlow
          .filter((txn) => txn.type === 'income')
          .reduce((sum, txn) => sum + (txn.amount || 0), 0);
        const totalExpense = cashFlow
          .filter((txn) => txn.type === 'expense')
          .reduce((sum, txn) => sum + (txn.amount || 0), 0);
        const dailyIncome = cashFlow
          .filter((txn) => {
            const txnDate = new Date(txn.created_at).toLocaleDateString('en-CA');
            console.log(`Comparing txn.created_at: ${txn.created_at} -> ${txnDate} with today: ${today}`);
            return txn.type === 'income' && txnDate === today;
          })
          .reduce((sum, txn) => sum + (txn.amount || 0), 0);
        const dailyExpense = cashFlow
          .filter((txn) => {
            const txnDate = new Date(txn.created_at).toLocaleDateString('en-CA');
            return txn.type === 'expense' && txnDate === today && !txn.item.includes('Stock Purchase');
          })
          .reduce((sum, txn) => sum + (txn.amount || 0), 0);
        const totalValue = inventory.reduce((sum, item) => sum + (item.quantity || 0) * (item.price_per_unit || 0), 0);

        console.log('totalIncome:', totalIncome, 'totalExpense:', totalExpense);
        console.log('dailyIncome:', dailyIncome, 'dailyExpense:', dailyExpense);
        console.log('totalInventoryValue:', totalValue);

        // Calculate Daily Net Profit: (total sale amount - (quantity sold * avg purchase price)) - expenses
        const dailySales = cashFlow.filter(txn => {
          const txnDate = new Date(txn.created_at).toLocaleDateString('en-CA');
          const isValid = txn.type === 'income' && 
                          !txn.category && 
                          txnDate === today && 
                          typeof txn.quantity === 'number' && 
                          txn.quantity > 0;
          console.log(`Transaction ID: ${txn.id}, isValidSale: ${isValid}, date: ${txn.created_at}, quantity: ${txn.quantity}`);
          return isValid;
        });
        console.log('dailySales:', dailySales);

        let totalSalesProfit = 0;
        const fishTypesSold = [...new Set(dailySales.map(txn => txn.item.replace(' Sale', '')))];
        console.log('fishTypesSold:', fishTypesSold);

        for (const fishType of fishTypesSold) {
          const salesForFish = dailySales.filter(txn => txn.item.replace(' Sale', '') === fishType);
          const totalQuantitySold = salesForFish.reduce((sum, txn) => sum + (txn.quantity || 0), 0);
          const totalSaleAmount = salesForFish.reduce((sum, txn) => sum + (txn.amount || 0), 0);
          console.log(`Fish: ${fishType}, totalQuantitySold: ${totalQuantitySold}, totalSaleAmount: ${totalSaleAmount}`);

          const inventoryItem = inventory.find(item => item.fish_type === fishType);
          if (!inventoryItem) {
            console.warn(`No inventory data for fish_type: ${fishType}, skipping profit calculation`);
            showToast(`Missing inventory for ${fishType}, profit calculation incomplete`, 'error');
            continue;
          }
          const avgPurchasePrice = inventoryItem.price_per_unit || 0;
          console.log(`Fish: ${fishType}, avgPurchasePrice: ${avgPurchasePrice}`);
          const fishProfit = totalSaleAmount - (totalQuantitySold * avgPurchasePrice);
          console.log(`Fish: ${fishType}, fishProfit: ${fishProfit}`);
          totalSalesProfit += fishProfit;
        }
        console.log('totalSalesProfit:', totalSalesProfit);
        const dailyNetProfit = totalSalesProfit - dailyExpense;
        console.log('dailyNetProfit:', dailyNetProfit);

        if (dailyNetProfit === 0 && dailySales.length > 0) {
          showToast('Daily Net Profit is 0, check console logs for details', 'error');
        }

        setCashInHand(totalIncome - totalExpense);
        setTotalInventoryValue(totalValue);
        setRunningCapital((totalIncome - totalExpense) + totalValue);
        setDailyRevenue(dailyIncome);
        setDailyNetProfit(dailyNetProfit);
        setRecentTransactions(transactionsWithDescriptions.slice(0, 10));
        setPartialPayments(partials || []);
      } catch (error) {
        console.error('Unexpected error in fetchMetrics:', error);
        showToast('An unexpected error occurred while fetching data', 'error');
      } finally {
        setLoading(false);
      }
    };

    fetchMetrics();

    // Real-time subscriptions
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

    return () => {
      supabase.removeChannel(cashFlowSubscription);
      supabase.removeChannel(partialsSubscription);
      supabase.removeChannel(inventorySubscription);
    };
  }, []);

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

      <h2 className="text-3xl font-bold text-secondary mb-6">Dashboard</h2>

      {/* Metrics Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-4 mb-8">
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
          <h3 className="text-lg font-semibold">Total Inventory Value</h3>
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
        </motion.div>
      </div>

      {/* Two-column layout for Recent Transactions and Partially Paid Transactions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left Card: Recent Transactions */}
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

        {/* Right Card: Partially Paid Transactions */}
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