import React, { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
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
      className={`fixed bottom-4 right-4 p-4 rounded-lg shadow-lg text-white ${type === "error" ? "bg-red-500" : "bg-green-500"}`}
    >
      {message}
    </motion.div>
  );
};

function CashFlow() {
  const [transactions, setTransactions] = useState([]);
  const [filteredTransactions, setFilteredTransactions] = useState([]);
  const [cashInHand, setCashInHand] = useState(0);
  const [cashFlowTrend, setCashFlowTrend] = useState(null); // null, 'up', 'down', 'neutral'
  const [type, setType] = useState("sale");
  const [fishType, setFishType] = useState("");
  const [unit, setUnit] = useState("qty");
  const [quantity, setQuantity] = useState("");
  const [totalPrice, setTotalPrice] = useState("");
  const [amountPaid, setAmountPaid] = useState("");
  const [customer, setCustomer] = useState("");
  const [item, setItem] = useState("");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("");
  const [description, setDescription] = useState("");
  const [fishTypes, setFishTypes] = useState([]);
  const [partialSalesPayments, setPartialSalesPayments] = useState([]);
  const [paymentAmount, setPaymentAmount] = useState({});
  const [filterType, setFilterType] = useState("all");
  const [filterCustomer, setFilterCustomer] = useState("");
  const [filterPartialCustomer, setFilterPartialCustomer] = useState(""); // New state for partial payments filter
  const [filterStartDate, setFilterStartDate] = useState("");
  const [filterEndDate, setFilterEndDate] = useState("");
  const [sortColumn, setSortColumn] = useState("created_at");
  const [sortDirection, setSortDirection] = useState("desc");
  const [loading, setLoading] = useState(false);
  const [formLoading, setFormLoading] = useState(false);
  const [toast, setToast] = useState(null);
  const [errors, setErrors] = useState({});
  const [isFormExpanded, setIsFormExpanded] = useState(true);
  const [lastAction, setLastAction] = useState(null); // Store last sale action for undo

  const showToast = (message, type) => {
    setToast({ message, type });
  };

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      // Fetch fish types
      const { data: fishData, error: fishError } = await supabase
        .from("fish_inventory")
        .select("fish_type, unit, quantity")
        .gt("quantity", 0)
        .order("fish_type", { ascending: true });
      if (fishError) {
        console.error("Error fetching fish types:", fishError);
        showToast(`Failed to fetch fish types: ${fishError.message}`, "error");
        return;
      }
      const uniqueFishTypes = [
        ...new Set(fishData?.map((f) => `${f.fish_type} (${f.unit})`)),
      ].map((item) => {
        const [fish_type, unit] = item
          .replace(" (", "|")
          .replace(")", "")
          .split("|");
        return { fish_type, unit };
      });
      setFishTypes(uniqueFishTypes);

      // Fetch transactions
      const { data: txnData, error: txnError } = await supabase
        .from("cash_flow")
        .select(
          "id, type, customer, item, quantity, amount, category, description, created_at",
        )
        .order("created_at", { ascending: false });
      if (txnError) {
        console.error("Error fetching transactions:", txnError);
        showToast(`Failed to fetch transactions: ${txnError.message}`, "error");
        return;
      }
      setTransactions(txnData || []);
      setFilteredTransactions(txnData || []);

      // Calculate cash in hand for current period (today)
      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);
      const todayEnd = new Date();
      todayEnd.setHours(23, 59, 59, 999);
      const { data: todayCashData, error: todayCashError } = await supabase
        .from("cash_flow")
        .select("type, amount, created_at")
        .gte("created_at", todayStart.toISOString())
        .lte("created_at", todayEnd.toISOString());
      if (todayCashError) {
        console.error(
          "Error calculating today's cash in hand:",
          todayCashError,
        );
        showToast(
          `Failed to calculate cash in hand: ${todayCashError.message}`,
          "error",
        );
        return;
      }
      const todayCashInHand = todayCashData.reduce(
        (sum, txn) => sum + (txn.type === "income" ? txn.amount : -txn.amount),
        0,
      );

      // Calculate cash in hand for previous period (yesterday)
      const yesterdayStart = new Date();
      yesterdayStart.setDate(yesterdayStart.getDate() - 1);
      yesterdayStart.setHours(0, 0, 0, 0);
      const yesterdayEnd = new Date();
      yesterdayEnd.setDate(yesterdayEnd.getDate() - 1);
      yesterdayEnd.setHours(23, 59, 59, 999);
      const { data: yesterdayCashData, error: yesterdayCashError } =
        await supabase
          .from("cash_flow")
          .select("type, amount, created_at")
          .gte("created_at", yesterdayStart.toISOString())
          .lte("created_at", yesterdayEnd.toISOString());
      if (yesterdayCashError) {
        console.error(
          "Error calculating yesterday's cash in hand:",
          yesterdayCashError,
        );
        showToast(
          `Failed to calculate previous period cash in hand: ${yesterdayCashError.message}`,
          "error",
        );
        return;
      }
      const yesterdayCashInHand = yesterdayCashData.reduce(
        (sum, txn) => sum + (txn.type === "income" ? txn.amount : -txn.amount),
        0,
      );

      // Set overall cash in hand
      const { data: allCashData, error: allCashError } = await supabase
        .from("cash_flow")
        .select("type, amount");
      if (allCashError) {
        console.error("Error calculating total cash in hand:", allCashError);
        showToast(
          `Failed to calculate total cash in hand: ${allCashError.message}`,
          "error",
        );
        return;
      }
      const cashInHandValue = allCashData.reduce(
        (sum, txn) => sum + (txn.type === "income" ? txn.amount : -txn.amount),
        0,
      );
      setCashInHand(cashInHandValue);

      // Determine cash flow trend
      if (todayCashInHand > yesterdayCashInHand) {
        setCashFlowTrend("up");
      } else if (todayCashInHand < yesterdayCashInHand) {
        setCashFlowTrend("down");
      } else {
        setCashFlowTrend("neutral");
      }

      // Fetch partial payments
      const { data: partials, error: partialError } = await supabase
        .from("partially_paid_transactions")
        .select("id, item, amount_owed, amount_paid, name, created_at")
        .is("supplier", null)
        .order("created_at", { ascending: false });
      if (partialError) {
        console.error("Error fetching partial sales payments:", partialError);
        showToast(
          `Failed to fetch partial sales payments: ${partialError.message}`,
          "error",
        );
        return;
      }
      setPartialSalesPayments(partials || []);
    } catch (error) {
      console.error("Unexpected error in fetchData:", error);
      showToast("An unexpected error occurred while fetching data", "error");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();

    const fishSubscription = supabase
      .channel("fish_inventory_changes")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "fish_inventory" },
        () => {
          fetchData();
        },
      )
      .subscribe();

    const cashFlowSubscription = supabase
      .channel("cash_flow_changes")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "cash_flow" },
        () => {
          fetchData();
        },
      )
      .subscribe();

    const partialsSubscription = supabase
      .channel("partial_payments_changes")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "partially_paid_transactions" },
        () => {
          fetchData();
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(fishSubscription);
      supabase.removeChannel(cashFlowSubscription);
      supabase.removeChannel(partialsSubscription);
    };
  }, [fetchData]);

  useEffect(() => {
    let result = [...transactions];

    if (filterType !== "all") {
      result = result.filter((txn) => {
        if (filterType === "sale")
          return txn.type === "income" && !txn.category;
        if (filterType === "expense") return txn.type === "expense";
        if (filterType === "other_income")
          return txn.type === "income" && txn.category;
        return true;
      });
    }

    if (filterCustomer) {
      result = result.filter((txn) =>
        txn.customer?.toLowerCase().includes(filterCustomer.toLowerCase()),
      );
    }

    if (filterStartDate) {
      result = result.filter(
        (txn) => new Date(txn.created_at) >= new Date(filterStartDate),
      );
    }
    if (filterEndDate) {
      result = result.filter(
        (txn) => new Date(txn.created_at) <= new Date(filterEndDate),
      );
    }

    result.sort((a, b) => {
      const isAsc = sortDirection === "asc";
      if (sortColumn === "created_at") {
        return isAsc
          ? new Date(a.created_at) - new Date(b.created_at)
          : new Date(b.created_at) - new Date(a.created_at);
      }
      if (sortColumn === "amount") {
        return isAsc ? a.amount - b.amount : b.amount - a.amount;
      }
      return 0;
    });

    setFilteredTransactions(result);
  }, [
    transactions,
    filterType,
    filterCustomer,
    filterStartDate,
    filterEndDate,
    sortColumn,
    sortDirection,
  ]);

  const validateForm = () => {
    const newErrors = {};
    if (type === "sale") {
      if (!fishType) newErrors.fishType = "Fish type is required";
      if (!quantity || parseFloat(quantity) <= 0)
        newErrors.quantity = "Valid quantity (positive number) is required";
      if (!totalPrice || parseFloat(totalPrice) <= 0)
        newErrors.totalPrice = "Valid total price is required";
      if (!amountPaid || parseFloat(amountPaid) < 0)
        newErrors.amountPaid = "Valid amount paid is required";
      if (!customer) newErrors.customer = "Customer name is required";
    } else if (type === "expense") {
      if (!item) newErrors.item = "Item is required";
      if (!amount || parseFloat(amount) <= 0)
        newErrors.amount = "Valid amount is required";
    } else if (type === "other_income") {
      if (!amount || parseFloat(amount) <= 0)
        newErrors.amount = "Valid amount is required";
      if (!category) newErrors.category = "Category is required";
      if (!description) newErrors.description = "Description is required";
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validateForm()) {
      showToast("Please fix form errors", "error");
      return;
    }
    setFormLoading(true);
    let newTransaction = {};
    let partialPayment = null;
    let inventoryUpdate = null;

    try {
      if (type === "sale") {
        const parsedQuantity = Number(parseFloat(quantity).toFixed(2)); // Ensure 2 decimal places
        const parsedTotalPrice = parseFloat(totalPrice);
        const parsedAmountPaid = parseFloat(amountPaid);

        // Insert into sales table
        const saleEntry = {
          fish_type: fishType,
          customer,
          quantity: parsedQuantity,
          unit,
          total_price: parsedTotalPrice,
          amount_paid: parsedAmountPaid,
          created_at: new Date().toISOString(),
        };
        const { data: saleData, error: saleError } = await supabase
          .from("sales")
          .insert([saleEntry])
          .select()
          .single();
        if (saleError) {
          console.error("Error adding sale to sales table:", saleError);
          showToast(`Failed to add sale: ${saleError.message}`, "error");
          return;
        }

        const { data: inventoryData, error: inventoryError } = await supabase
          .from("fish_inventory")
          .select("id, quantity, total_stock_price, price_per_unit")
          .eq("fish_type", fishType)
          .eq("unit", unit)
          .single();
        if (inventoryError && inventoryError.code !== "PGRST116") {
          console.error("Error checking inventory:", inventoryError);
          showToast(
            `Failed to check inventory: ${inventoryError.message}`,
            "error",
          );
          return;
        }
        if (!inventoryData || parseFloat(inventoryData.quantity) < parsedQuantity) {
          showToast(
            `Insufficient stock for ${fishType} (${unit}). Available: ${inventoryData?.quantity.toFixed(2) || 0} ${unit}`,
            "error",
          );
          return;
        }

        const newQuantity = (parseFloat(inventoryData.quantity) - parsedQuantity).toFixed(2);
        if (parseFloat(newQuantity) === 0) {
          const { error: deleteError } = await supabase
            .from("fish_inventory")
            .delete()
            .eq("id", inventoryData.id);
          if (deleteError) {
            console.error("Error deleting zero-quantity stock:", deleteError);
            showToast(
              `Failed to delete zero-quantity stock: ${deleteError.message}`,
              "error",
            );
            return;
          }
          inventoryUpdate = { id: inventoryData.id, wasDeleted: true };
        } else {
          const newTotalStockPrice = (parseFloat(newQuantity) * parseFloat(inventoryData.price_per_unit)).toFixed(2);
          const { error: updateError } = await supabase
            .from("fish_inventory")
            .update({
              quantity: parseFloat(newQuantity),
              total_stock_price: parseFloat(newTotalStockPrice),
              created_at: new Date().toISOString(),
            })
            .eq("id", inventoryData.id);
          if (updateError) {
            console.error("Error updating inventory:", updateError);
            showToast(
              `Failed to update inventory: ${updateError.message}`,
              "error",
            );
            return;
          }
          inventoryUpdate = {
            id: inventoryData.id,
            previousQuantity: inventoryData.quantity,
            previousTotalStockPrice: inventoryData.total_stock_price,
            wasDeleted: false,
          };
        }

        newTransaction = {
          type: "income",
          customer,
          item: `${fishType} Sale`,
          quantity: parsedQuantity,
          amount: parsedAmountPaid,
          created_at: new Date().toISOString(),
        };
        const { data: txnData, error: txnError } = await supabase
          .from("cash_flow")
          .insert([newTransaction])
          .select()
          .single();
        if (txnError) {
          console.error("Error adding transaction:", txnError);
          showToast(`Failed to add transaction: ${txnError.message}`, "error");
          return;
        }
        newTransaction.id = txnData.id;

        if (parsedAmountPaid < parsedTotalPrice) {
          partialPayment = {
            item: `${fishType} Sale`,
            amount_owed: parsedTotalPrice - parsedAmountPaid,
            amount_paid: parsedAmountPaid,
            name: customer,
            created_at: new Date().toISOString(),
          };
          const { data: partialData, error: partialError } = await supabase
            .from("partially_paid_transactions")
            .insert([partialPayment])
            .select()
            .single();
          if (partialError) {
            console.error("Error adding partial payment:", partialError);
            showToast(
              `Failed to add partial payment: ${partialError.message}`,
              "error",
            );
          }
          partialPayment.id = partialData?.id;
        }

        // Store last action for undo
        setLastAction({
          type: "sale",
          transaction: newTransaction,
          partialPayment,
          inventoryUpdate: {
            fishType,
            unit,
            quantity: parsedQuantity,
            ...inventoryUpdate,
          },
          saleId: saleData.id,
        });

        // Clear form
        setType("sale");
        setFishType("");
        setUnit("qty");
        setQuantity("");
        setTotalPrice("");
        setAmountPaid("");
        setCustomer("");
        setItem("");
        setAmount("");
        setCategory("");
        setDescription("");
        setErrors({});
        await fetchData();
        showToast("Transaction logged successfully!", "success");
      } else if (type === "expense") {
        const parsedAmount = parseFloat(amount);
        newTransaction = {
          type: "expense",
          item,
          amount: parsedAmount,
          created_at: new Date().toISOString(),
        };
        const { data: txnData, error: txnError } = await supabase
          .from("cash_flow")
          .insert([newTransaction])
          .select()
          .single();
        if (txnError) {
          console.error("Error adding transaction:", txnError);
          showToast(`Failed to add transaction: ${txnError.message}`, "error");
          return;
        }
        newTransaction.id = txnData.id;

        // Store last action for undo
        setLastAction({
          type: "expense",
          transaction: newTransaction,
        });

        setItem("");
        setAmount("");
        setErrors({});
        await fetchData();
        showToast("Transaction logged successfully!", "success");
      } else if (type === "other_income") {
        const parsedAmount = parseFloat(amount);
        newTransaction = {
          type: "income",
          category,
          description,
          amount: parsedAmount,
          created_at: new Date().toISOString(),
        };
        const { data: txnData, error: txnError } = await supabase
          .from("cash_flow")
          .insert([newTransaction])
          .select()
          .single();
        if (txnError) {
          console.error("Error adding transaction:", txnError);
          showToast(`Failed to add transaction: ${txnError.message}`, "error");
          return;
        }
        newTransaction.id = txnData.id;

        // Store last action for undo
        setLastAction({
          type: "other_income",
          transaction: newTransaction,
        });

        setAmount("");
        setCategory("");
        setDescription("");
        setErrors({});
        await fetchData();
        showToast("Transaction logged successfully!", "success");
      }
    } catch (error) {
      console.error("Unexpected error in handleSubmit:", error);
      showToast("An unexpected error occurred", "error");
    } finally {
      setFormLoading(false);
    }
  };

  const handleUndo = async () => {
    if (!lastAction) {
      showToast("No action to undo", "error");
      return;
    }

    setFormLoading(true);
    try {
      if (lastAction.type === "sale") {
        // Delete sale from sales table
        if (lastAction.saleId) {
          const { error: saleError } = await supabase
            .from("sales")
            .delete()
            .eq("id", lastAction.saleId);
          if (saleError) {
            console.error("Error undoing sale:", saleError);
            showToast(`Failed to undo sale: ${saleError.message}`, "error");
            return;
          }
        }

        // Delete cash flow transaction
        const { error: txnError } = await supabase
          .from("cash_flow")
          .delete()
          .eq("id", lastAction.transaction.id);
        if (txnError) {
          console.error("Error undoing transaction:", txnError);
          showToast(`Failed to undo transaction: ${txnError.message}`, "error");
          return;
        }

        // Delete partial payment if exists
        if (lastAction.partialPayment?.id) {
          const { error: partialError } = await supabase
            .from("partially_paid_transactions")
            .delete()
            .eq("id", lastAction.partialPayment.id);
          if (partialError) {
            console.error("Error undoing partial payment:", partialError);
            showToast(
              `Failed to undo partial payment: ${partialError.message}`,
              "error",
            );
          }
        }

        // Restore inventory
        if (lastAction.inventoryUpdate) {
          if (lastAction.inventoryUpdate.wasDeleted) {
            // Re-insert deleted inventory record
            const { error: insertError } = await supabase
              .from("fish_inventory")
              .insert({
                fish_type: lastAction.inventoryUpdate.fishType,
                unit: lastAction.inventoryUpdate.unit,
                quantity: parseFloat(lastAction.inventoryUpdate.quantity),
                price_per_unit: lastAction.inventoryUpdate.previousTotalStockPrice / lastAction.inventoryUpdate.previousQuantity,
                total_stock_price: parseFloat(lastAction.inventoryUpdate.previousTotalStockPrice),
                created_at: new Date().toISOString(),
              });
            if (insertError) {
              console.error("Error restoring inventory:", insertError);
              showToast(
                `Failed to restore inventory: ${insertError.message}`,
                "error",
              );
              return;
            }
          } else {
            // Update existing inventory record
            const { data: inventoryData, error: fetchError } = await supabase
              .from("fish_inventory")
              .select("quantity, total_stock_price")
              .eq("id", lastAction.inventoryUpdate.id)
              .single();
            if (fetchError) {
              console.error("Error fetching inventory for undo:", fetchError);
              showToast(
                `Failed to fetch inventory for undo: ${fetchError.message}`,
                "error",
              );
              return;
            }
            const restoredQuantity = (parseFloat(inventoryData.quantity) + parseFloat(lastAction.inventoryUpdate.quantity)).toFixed(2);
            const restoredTotalStockPrice = (parseFloat(inventoryData.total_stock_price) + parseFloat(lastAction.inventoryUpdate.previousTotalStockPrice)).toFixed(2);
            const { error: updateError } = await supabase
              .from("fish_inventory")
              .update({
                quantity: parseFloat(restoredQuantity),
                total_stock_price: parseFloat(restoredTotalStockPrice),
                created_at: new Date().toISOString(),
              })
              .eq("id", lastAction.inventoryUpdate.id);
            if (updateError) {
              console.error("Error restoring inventory:", updateError);
              showToast(
                `Failed to restore inventory: ${updateError.message}`,
                "error",
              );
              return;
            }
          }
        }
      } else if (lastAction.type === "expense" || lastAction.type === "other_income") {
        // Delete cash flow transaction
        const { error: txnError } = await supabase
          .from("cash_flow")
          .delete()
          .eq("id", lastAction.transaction.id);
        if (txnError) {
          console.error("Error undoing transaction:", txnError);
          showToast(`Failed to undo transaction: ${txnError.message}`, "error");
          return;
        }
      }

      setLastAction(null);
      await fetchData();
      showToast("Action undone successfully!", "success");
    } catch (error) {
      console.error("Unexpected error in handleUndo:", error);
      showToast("An unexpected error occurred while undoing action", "error");
    } finally {
      setFormLoading(false);
    }
  };

  const handleAddSalesPayment = async (id) => {
    const amountToAdd = parseFloat(paymentAmount[id] || 0);
    if (!amountToAdd || amountToAdd <= 0) {
      showToast("Please enter a valid payment amount", "error");
      return;
    }

    setFormLoading(true);
    try {
      const { data, error } = await supabase
        .from("partially_paid_transactions")
        .select("amount_paid, amount_owed, item, name")
        .eq("id", id)
        .single();

      if (error) {
        console.error("Error fetching transaction:", error);
        showToast(`Failed to fetch transaction: ${error.message}`, "error");
        return;
      }

      const newAmountPaid = (parseFloat(data.amount_paid) + amountToAdd).toFixed(2);
      const newAmountOwed = (parseFloat(data.amount_owed) - amountToAdd).toFixed(2);

      if (parseFloat(newAmountOwed) < 0) {
        showToast("Payment exceeds amount owed", "error");
        return;
      }

      const cashFlowEntry = {
        type: "income",
        item: `Payment for ${data.item}`,
        amount: amountToAdd,
        customer: data.name,
        created_at: new Date().toISOString(),
      };
      const { error: cashFlowError } = await supabase
        .from("cash_flow")
        .insert([cashFlowEntry]);
      if (cashFlowError) {
        console.error("Error adding income to cash_flow:", cashFlowError);
        showToast(`Failed to record income: ${cashFlowError.message}`, "error");
      }

      if (parseFloat(newAmountOwed) === 0) {
        const { error: deleteError } = await supabase
          .from("partially_paid_transactions")
          .delete()
          .eq("id", id);

        if (deleteError) {
          console.error("Error deleting fully paid transaction:", deleteError);
          showToast(
            `Failed to delete transaction: ${deleteError.message}`,
            "error",
          );
          return;
        }
      } else {
        const { error: updateError } = await supabase
          .from("partially_paid_transactions")
          .update({ amount_paid: parseFloat(newAmountPaid), amount_owed: parseFloat(newAmountOwed) })
          .eq("id", id);

        if (updateError) {
          console.error("Error updating payment:", updateError);
          showToast(
            `Failed to update payment: ${updateError.message}`,
            "error",
          );
          return;
        }
      }

      setPaymentAmount({ ...paymentAmount, [id]: "" });
      await fetchData();
      showToast("Payment added successfully!", "success");
    } catch (error) {
      console.error("Unexpected error in handleAddSalesPayment:", error);
      showToast("An unexpected error occurred", "error");
    } finally {
      setFormLoading(false);
    }
  };

  const getTypeClass = (type, category) => {
    if (type === "income" && !category)
      return "bg-green-500 text-white px-2 py-1 rounded";
    if (type === "expense") return "bg-red-500 text-white px-2 py-1 rounded";
    if (type === "income" && category)
      return "bg-blue-500 text-white px-2 py-1 rounded";
    return "";
  };

  const handleSort = (column) => {
    if (sortColumn === column) {
      setSortDirection(sortDirection === "asc" ? "desc" : "asc");
    } else {
      setSortColumn(column);
      setSortDirection("asc");
    }
  };

  // Format quantity for display
  const formatQuantity = (qty) => {
    if (!qty) return "-";
    return parseFloat(qty).toFixed(2);
  };

  // Calculate count of unique people and total amount owed
  const uniquePeopleCount = [...new Set(partialSalesPayments.map(txn => txn.name))].length;
  const totalAmountOwed = partialSalesPayments.reduce((sum, txn) => sum + parseFloat(txn.amount_owed), 0).toFixed(2);

  // Filter partial sales payments by customer name
  const filteredPartialPayments = partialSalesPayments.filter(txn =>
    filterPartialCustomer
      ? txn.name.toLowerCase().includes(filterPartialCustomer.toLowerCase())
      : true
  );

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.5 }}
      className="bg-white p-6 rounded-lg shadow relative"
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

      <h2 className="text-3xl font-bold text-secondary mb-4">Cash Flow</h2>
      <div className="mb-4">
        <h3 className="text-xl font-bold text-secondary flex items-center">
          Cash in Hand: TZS{" "}
          {cashInHand.toLocaleString("en-TZ", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })}
          {cashFlowTrend && (
            <span
              className={`ml-2 text-lg ${
                cashFlowTrend === "up"
                  ? "text-green-500"
                  : cashFlowTrend === "down"
                    ? "text-red-500"
                    : "text-gray-500"
              }`}
            >
              {cashFlowTrend === "up"
                ? "↑"
                : cashFlowTrend === "down"
                  ? "↓"
                  : "—"}
            </span>
          )}
        </h3>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        <motion.div
          initial={{ scale: 0.9 }}
          animate={{ scale: 1 }}
          className="p-6 bg-gray-50 rounded-lg shadow border h-[600px] overflow-auto"
        >
          <div className="sticky top-0 bg-gray-50 z-10 sm:bg-transparent sm:static">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-2xl font-bold text-secondary">
                Log Transaction
              </h3>
              <div className="flex gap-2">
                {lastAction && (
                  <button
                    onClick={handleUndo}
                    disabled={formLoading}
                    className={`p-2 rounded text-white flex items-center justify-center ${
                      formLoading
                        ? "bg-gray-400 cursor-not-allowed"
                        : "bg-red-500 hover:bg-red-600 transition"
                    }`}
                  >
                    {formLoading ? (
                      <>
                        <svg
                          className="animate-spin h-5 w-5 mr-2 text-white"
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
                        Undoing...
                      </>
                    ) : (
                      "Undo Last Action"
                    )}
                  </button>
                )}
                <button
                  className="sm:hidden text-primary font-semibold"
                  onClick={() => setIsFormExpanded(!isFormExpanded)}
                >
                  {isFormExpanded ? "Collapse" : "Expand"}
                </button>
              </div>
            </div>
            <div className="mb-4">
              <label className="block text-secondary mb-2">Type</label>
              <select
                value={type}
                onChange={(e) => {
                  setType(e.target.value);
                  setIsFormExpanded(true);
                }}
                className="w-full sm:w-1/2 p-2 border rounded"
                required
              >
                <option value="sale">Sale</option>
                <option value="expense">Expense</option>
                <option value="other_income">Other Income</option>
              </select>
            </div>
          </div>

          <form onSubmit={handleSubmit}>
            <AnimatePresence>
              {(isFormExpanded || window.innerWidth >= 640) && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.3 }}
                >
                  {type === "sale" && (
                    <>
                      <div className="mb-4">
                        <label className="block text-secondary mb-2">
                          Fish Type
                        </label>
                        <select
                          value={`${fishType} (${unit})`}
                          onChange={(e) => {
                            const [selectedFishType, selectedUnit] =
                              e.target.value
                                .replace(" (", "|")
                                .replace(")", "")
                                .split("|");
                            setFishType(selectedFishType);
                            setUnit(selectedUnit);
                            setErrors({ ...errors, fishType: "" });
                          }}
                          className={`w-full sm:w-3/4 p-2 border rounded ${errors.fishType ? "border-red-500" : ""}`}
                          required
                        >
                          <option value="">Select Fish Type</option>
                          {fishTypes.map(({ fish_type, unit }) => (
                            <option
                              key={`${fish_type}-${unit}`}
                              value={`${fish_type} (${unit})`}
                            >
                              {fish_type} ({unit})
                            </option>
                          ))}
                        </select>
                        {errors.fishType && (
                          <p className="text-red-500 text-sm mt-1">
                            {errors.fishType}
                          </p>
                        )}
                      </div>
                      <div className="mb-4">
                        <label className="block text-secondary mb-2">
                          Unit
                        </label>
                        <div className="flex gap-4">
                          <label className="flex items-center">
                            <input
                              type="radio"
                              value="qty"
                              checked={unit === "qty"}
                              onChange={(e) => setUnit(e.target.value)}
                              className="mr-2"
                            />
                            Qty
                          </label>
                          <label className="flex items-center">
                            <input
                              type="radio"
                              value="kg"
                              checked={unit === "kg"}
                              onChange={(e) => setUnit(e.target.value)}
                              className="mr-2"
                            />
                            Kg
                          </label>
                        </div>
                      </div>
                      <div className="mb-4">
                        <label className="block text-secondary mb-2">
                          Quantity
                        </label>
                        <input
                          type="number"
                          placeholder="Enter quantity (e.g., 2.12)"
                          value={quantity}
                          onChange={(e) => {
                            const value = e.target.value;
                            // Allow empty input or valid number with up to 2 decimal places
                            if (value === "" || /^\d*\.?\d{0,2}$/.test(value)) {
                              setQuantity(value);
                              setErrors({ ...errors, quantity: "" });
                            }
                          }}
                          className={`w-full sm:w-1/2 p-2 border rounded ${errors.quantity ? "border-red-500" : ""}`}
                          step="0.01"
                          min="0.01"
                          required
                        />
                        {errors.quantity && (
                          <p className="text-red-500 text-sm mt-1">
                            {errors.quantity}
                          </p>
                        )}
                      </div>
                      <div className="mb-4">
                        <label className="block text-secondary mb-2">
                          Total Price (TZS)
                        </label>
                        <input
                          type="number"
                          placeholder="Enter total price"
                          value={totalPrice}
                          onChange={(e) => {
                            setTotalPrice(e.target.value);
                            setErrors({ ...errors, totalPrice: "" });
                          }}
                          className={`w-full sm:w-1/2 p-2 border rounded ${errors.totalPrice ? "border-red-500" : ""}`}
                          step="0.01"
                          required
                        />
                        {errors.totalPrice && (
                          <p className="text-red-500 text-sm mt-1">
                            {errors.totalPrice}
                          </p>
                        )}
                      </div>
                      <div className="mb-4">
                        <label className="block text-secondary mb-2">
                          Amount Paid (TZS)
                        </label>
                        <input
                          type="number"
                          placeholder="Enter amount paid"
                          value={amountPaid}
                          onChange={(e) => {
                            setAmountPaid(e.target.value);
                            setErrors({ ...errors, amountPaid: "" });
                          }}
                          className={`w-full sm:w-1/2 p-2 border rounded ${errors.amountPaid ? "border-red-500" : ""}`}
                          step="0.01"
                          required
                        />
                        {errors.amountPaid && (
                          <p className="text-red-500 text-sm mt-1">
                            {errors.amountPaid}
                          </p>
                        )}
                      </div>
                      <div className="mb-4">
                        <label className="block text-secondary mb-2">
                          Customer Name
                        </label>
                        <input
                          type="text"
                          placeholder="Enter customer name"
                          value={customer}
                          onChange={(e) => {
                            setCustomer(e.target.value);
                            setErrors({ ...errors, customer: "" });
                          }}
                          className={`w-full sm:w-3/4 p-2 border rounded ${errors.customer ? "border-red-500" : ""}`}
                          required
                        />
                        {errors.customer && (
                          <p className="text-red-500 text-sm mt-1">
                            {errors.customer}
                          </p>
                        )}
                      </div>
                    </>
                  )}

                  {type === "expense" && (
                    <>
                      <div className="mb-4">
                        <label className="block text-secondary mb-2">
                          Item
                        </label>
                        <input
                          type="text"
                          placeholder="Enter item"
                          value={item}
                          onChange={(e) => {
                            setItem(e.target.value);
                            setErrors({ ...errors, item: "" });
                          }}
                          className={`w-full sm:w-3/4 p-2 border rounded ${errors.item ? "border-red-500" : ""}`}
                          required
                        />
                        {errors.item && (
                          <p className="text-red-500 text-sm mt-1">
                            {errors.item}
                          </p>
                        )}
                      </div>
                      <div className="mb-4">
                        <label className="block text-secondary mb-2">
                          Amount (TZS)
                        </label>
                        <input
                          type="number"
                          placeholder="Enter amount"
                          value={amount}
                          onChange={(e) => {
                            setAmount(e.target.value);
                            setErrors({ ...errors, amount: "" });
                          }}
                          className={`w-full sm:w-1/2 p-2 border rounded ${errors.amount ? "border-red-500" : ""}`}
                          step="0.01"
                          required
                        />
                        {errors.amount && (
                          <p className="text-red-500 text-sm mt-1">
                            {errors.amount}
                          </p>
                        )}
                      </div>
                    </>
                  )}

                  {type === "other_income" && (
                    <>
                      <div className="mb-4">
                        <label className="block text-secondary mb-2">
                          Amount (TZS)
                        </label>
                        <input
                          type="number"
                          placeholder="Enter amount"
                          value={amount}
                          onChange={(e) => {
                            setAmount(e.target.value);
                            setErrors({ ...errors, amount: "" });
                          }}
                          className={`w-full sm:w-1/2 p-2 border rounded ${errors.amount ? "border-red-500" : ""}`}
                          step="0.01"
                          required
                        />
                        {errors.amount && (
                          <p className="text-red-500 text-sm mt-1">
                            {errors.amount}
                          </p>
                        )}
                      </div>
                      <div className="mb-4">
                        <label className="block text-secondary mb-2">
                          Category
                        </label>
                        <input
                          type="text"
                          placeholder="Enter category"
                          value={category}
                          onChange={(e) => {
                            setCategory(e.target.value);
                            setErrors({ ...errors, category: "" });
                          }}
                          className={`w-full sm:w-3/4 p-2 border rounded ${errors.category ? "border-red-500" : ""}`}
                          required
                        />
                        {errors.category && (
                          <p className="text-red-500 text-sm mt-1">
                            {errors.category}
                          </p>
                        )}
                      </div>
                      <div className="mb-4">
                        <label className="block text-secondary mb-2">
                          Description
                        </label>
                        <input
                          type="text"
                          placeholder="Enter description"
                          value={description}
                          onChange={(e) => {
                            setDescription(e.target.value);
                            setErrors({ ...errors, description: "" });
                          }}
                          className={`w-full sm:w-3/4 p-2 border rounded ${errors.description ? "border-red-500" : ""}`}
                          required
                        />
                        {errors.description && (
                          <p className="text-red-500 text-sm mt-1">
                            {errors.description}
                          </p>
                        )}
                      </div>
                    </>
                  )}

                  <button
                    type="submit"
                    disabled={formLoading}
                    className={`w-full sm:w-1/2 p-2 rounded text-white flex items-center justify-center ${
                      formLoading
                        ? "bg-gray-400 cursor-not-allowed"
                        : "bg-primary hover:bg-red-600 transition"
                    }`}
                  >
                    {formLoading ? (
                      <>
                        <svg
                          className="animate-spin h-5 w-5 mr-2 text-white"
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
                        Processing...
                      </>
                    ) : (
                      "Save Transaction"
                    )}
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </form>
        </motion.div>

        <motion.div
          initial={{ scale: 0.9 }}
          animate={{ scale: 1 }}
          className="p-6 bg-gray-50 rounded-lg shadow border h-[600px] overflow-y-auto"
        >
          <h3 className="text-2xl font-bold text-secondary mb-4 sticky top-0 bg-gray-50 z-10">
            Transaction History
          </h3>

          {loading ? (
            <div className="flex justify-center items-center h-full">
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
            <>
              <div className="mb-4 flex flex-col gap-4">
                <div className="flex flex-col sm:flex-row gap-4">
                  <div className="flex-1">
                    <label className="block text-secondary mb-2">
                      Filter by Type
                    </label>
                    <select
                      value={filterType}
                      onChange={(e) => setFilterType(e.target.value)}
                      className="w-full p-2 border rounded"
                    >
                      <option value="all">All</option>
                      <option value="sale">Sale</option>
                      <option value="expense">Expense</option>
                      <option value="other_income">Other Income</option>
                    </select>
                  </div>
                  <div className="flex-1">
                    <label className="block text-secondary mb-2">
                      Search Customer
                    </label>
                    <input
                      type="text"
                      placeholder="Enter customer name"
                      value={filterCustomer}
                      onChange={(e) => setFilterCustomer(e.target.value)}
                      className="w-full p-2 border rounded"
                    />
                  </div>
                </div>
                <div className="flex flex-col sm:flex-row gap-4">
                  <div className="flex-1">
                    <label className="block text-secondary mb-2">
                      Start Date
                    </label>
                    <input
                      type="date"
                      value={filterStartDate}
                      onChange={(e) => setFilterStartDate(e.target.value)}
                      className="w-full p-2 border rounded"
                    />
                  </div>
                  <div className="flex-1">
                    <label className="block text-secondary mb-2">
                      End Date
                    </label>
                    <input
                      type="date"
                      value={filterEndDate}
                      onChange={(e) => setFilterEndDate(e.target.value)}
                      className="w-full p-2 border rounded"
                    />
                  </div>
                </div>
              </div>

              <table className="w-full border-collapse">
                <thead>
                  <tr className="bg-secondary text-white sticky top-28 z-10">
                    <th
                      className="p-2 text-left cursor-pointer hover:bg-secondary-dark"
                      onClick={() => handleSort("created_at")}
                    >
                      Date{" "}
                      {sortColumn === "created_at" &&
                        (sortDirection === "asc" ? "↑" : "↓")}
                    </th>
                    <th className="p-2 text-left">Customer</th>
                    <th className="p-2 text-left">Type</th>
                    <th className="p-2 text-left">Item</th>
                    <th className="p-2 text-left">Qty</th>
                    <th
                      className="p-2 text-left cursor-pointer hover:bg-secondary-dark"
                      onClick={() => handleSort("amount")}
                    >
                      Amount{" "}
                      {sortColumn === "amount" &&
                        (sortDirection === "asc" ? "↑" : "↓")}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredTransactions.map((txn) => (
                    <motion.tr
                      key={txn.id}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="border-b"
                    >
                      <td className="p-2">
                        {new Date(txn.created_at).toLocaleDateString()}
                      </td>
                      <td className="p-2">{txn.customer || "-"}</td>
                      <td className="p-2">
                        <span className={getTypeClass(txn.type, txn.category)}>
                          {txn.type === "expense"
                            ? "Expense"
                            : txn.category
                              ? "Inflow"
                              : "Sale"}
                        </span>
                      </td>
                      <td className="p-2">{txn.item || "-"}</td>
                      <td className="p-2">{formatQuantity(txn.quantity)}</td>
                      <td className="p-2">
                        TZS{" "}
                        {txn.amount.toLocaleString("en-TZ", {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </td>
                    </motion.tr>
                  ))}
                </tbody>
              </table>
              {filteredTransactions.length === 0 && (
                <p className="text-gray-600 mt-4">No transactions found.</p>
              )}
            </>
          )}
        </motion.div>
      </div>

      <motion.div
        initial={{ scale: 0.9 }}
        animate={{ scale: 1 }}
        className="p-6 bg-gray-50 rounded-lg shadow border mt-6"
      >
        <h3 className="text-2xl font-bold text-secondary mb-2">
          Partially Paid Sales Transactions
        </h3>
        <div className="mb-4">
          <p className="text-secondary">
            Total Customers: {uniquePeopleCount}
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
            Filter by Customer
          </label>
          <input
            type="text"
            placeholder="Enter customer name"
            value={filterPartialCustomer}
            onChange={(e) => setFilterPartialCustomer(e.target.value)}
            className="w-full sm:w-1/2 p-2 border rounded"
          />
        </div>
        <table className="w-full border-collapse">
          <thead>
            <tr className="bg-secondary text-white">
              <th className="p-2 text-left">Customer</th>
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
                <td className="p-2">{txn.name}</td>
                <td className="p-2">{txn.item}</td>
                <td className="p-2">
                  TZS{" "}
                  {txn.amount_owed.toLocaleString("en-TZ", {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </td>
                <td className="p-2">
                  TZS{" "}
                  {txn.amount_paid.toLocaleString("en-TZ", {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </td>
                <td className="p-2">
                  <input
                    type="number"
                    placeholder="Payment"
                    value={paymentAmount[txn.id] || ""}
                    onChange={(e) =>
                      setPaymentAmount({
                        ...paymentAmount,
                        [txn.id]: e.target.value,
                      })
                    }
                    className="p-1 border rounded w-24 mr-2"
                    step="0.01"
                  />
                  <button
                    onClick={() => handleAddSalesPayment(txn.id)}
                    disabled={formLoading}
                    className={`p-1 rounded text-white flex items-center justify-center ${
                      formLoading
                        ? "bg-gray-400 cursor-not-allowed"
                        : "bg-primary hover:bg-red-600 transition"
                    }`}
                  >
                    {formLoading ? (
                      <>
                        <svg
                          className="animate-spin h-5 w-5 mr-2 text-white"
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
                        Processing...
                      </>
                    ) : (
                      "Add Payment"
                    )}
                  </button>
                </td>
              </motion.tr>
            ))}
          </tbody>
        </table>
        {filteredPartialPayments.length === 0 && (
          <p className="text-gray-600 mt-4">
            No partially paid sales transactions found.
          </p>
        )}
      </motion.div>
    </motion.div>
  );
}

export default CashFlow;