import React, { useState, useEffect, useCallback } from "react";
import { motion } from "framer-motion";
import { supabase } from "../supabaseClient";

function Sales() {
  const [fishTypes, setFishTypes] = useState([]);
  const [salesList, setSalesList] = useState([]);
  // Form state for adding sale
  const [fishType, setFishType] = useState("");
  const [customer, setCustomer] = useState("");
  const [unit, setUnit] = useState("qty"); // 'kg' or 'qty'
  const [quantity, setQuantity] = useState("");
  const [totalPrice, setTotalPrice] = useState("");
  const [amountPaid, setAmountPaid] = useState("");

  const fetchData = useCallback(async () => {
    try {
      // Fetch distinct fish types with available stock
      const { data: fishData, error: fishError } = await supabase
        .from("fish_inventory")
        .select("fish_type")
        .gt("quantity", 0)
        .order("fish_type", { ascending: true });
      if (fishError) {
        console.error("Error fetching fish types:", fishError);
        alert(`Failed to fetch fish types: ${fishError.message}`);
        return;
      }
      const uniqueFishTypes = [
        ...new Set(fishData?.map((f) => f.fish_type) || []),
      ];
      setFishTypes(uniqueFishTypes);

      // Fetch sales history
      const { data: salesData, error: salesError } = await supabase
        .from("sales")
        .select("*")
        .order("created_at", { ascending: false });
      if (salesError) {
        console.error("Error fetching sales:", salesError);
        alert(`Failed to fetch sales: ${salesError.message}`);
        return;
      }
      setSalesList(salesData || []);
    } catch (error) {
      console.error("Unexpected error in fetchData:", error);
      alert("An unexpected error occurred while fetching data");
    }
  }, []);

  useEffect(() => {
    fetchData();

    // Real-time subscriptions
    const fishInventorySubscription = supabase
      .channel("fish_inventory_changes")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "fish_inventory" },
        () => {
          fetchData();
        },
      )
      .subscribe();

    const salesSubscription = supabase
      .channel("sales_changes")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "sales" },
        () => {
          fetchData();
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(fishInventorySubscription);
      supabase.removeChannel(salesSubscription);
    };
  }, [fetchData]);

  const handleAddSale = async (e) => {
    e.preventDefault();
    if (!fishType || !customer || !quantity || !totalPrice || !amountPaid) {
      alert("Please fill all fields");
      return;
    }

    const parsedQuantity = parseFloat(quantity);
    const parsedTotalPrice = parseFloat(totalPrice);
    const parsedAmountPaid = parseFloat(amountPaid);

    if (
      isNaN(parsedQuantity) ||
      parsedQuantity <= 0 ||
      isNaN(parsedTotalPrice) ||
      parsedTotalPrice <= 0 ||
      isNaN(parsedAmountPaid) ||
      parsedAmountPaid < 0
    ) {
      alert(
        "Please enter valid numbers for quantity, total price, and amount paid",
      );
      return;
    }

    try {
      // Check available stock
      const { data: inventoryData, error: inventoryError } = await supabase
        .from("fish_inventory")
        .select("id, quantity")
        .eq("fish_type", fishType)
        .order("created_at", { ascending: true });
      if (inventoryError) {
        console.error("Error checking inventory:", inventoryError);
        alert(`Failed to check inventory: ${inventoryError.message}`);
        return;
      }

      const totalAvailable = inventoryData.reduce(
        (sum, item) => sum + item.quantity,
        0,
      );
      if (totalAvailable < parsedQuantity) {
        alert(
          `Insufficient stock for ${fishType}. Available: ${totalAvailable} ${unit}`,
        );
        return;
      }

      // Update fish_inventory (reduce stock)
      let remainingQuantity = parsedQuantity;
      for (const item of inventoryData) {
        if (remainingQuantity <= 0) break;
        const deduct = Math.min(item.quantity, remainingQuantity);
        const newQuantity = item.quantity - deduct;
        remainingQuantity -= deduct;

        const { error: updateError } = await supabase
          .from("fish_inventory")
          .update({ quantity: newQuantity })
          .eq("id", item.id);
        if (updateError) {
          console.error("Error updating inventory:", updateError);
          alert(`Failed to update inventory: ${updateError.message}`);
          return;
        }
      }

      // Insert sale into sales table
      const newSale = {
        fish_type: fishType,
        customer,
        quantity: parsedQuantity,
        unit,
        total_price: parsedTotalPrice,
        amount_paid: parsedAmountPaid,
        created_at: new Date().toISOString(),
      };
      const { error: saleError } = await supabase
        .from("sales")
        .insert([newSale]);
      if (saleError) {
        console.error("Error adding sale:", saleError);
        alert(`Failed to add sale: ${saleError.message}`);
        return;
      }

      // Insert income into cash_flow
      if (parsedAmountPaid > 0) {
        const cashFlowEntry = {
          type: "income",
          customer,
          item: `${fishType} Sale`,
          quantity: parsedQuantity,
          amount: parsedAmountPaid,
          created_at: new Date().toISOString(),
        };
        const { error: cashFlowError } = await supabase
          .from("cash_flow")
          .insert([cashFlowEntry]);
        if (cashFlowError) {
          console.error("Error adding income to cash_flow:", cashFlowError);
          alert(`Failed to record income: ${cashFlowError.message}`);
          // Sale was added; cash flow failure is non-critical
        }
      }

      // Insert partial payment if amount_paid < total_price
      if (parsedAmountPaid < parsedTotalPrice) {
        const partialPayment = {
          item: `${fishType} Sale`,
          amount_owed: parsedTotalPrice - parsedAmountPaid,
          amount_paid: parsedAmountPaid,
          name: customer,
          created_at: new Date().toISOString(),
        };
        const { error: partialError } = await supabase
          .from("partially_paid_transactions")
          .insert([partialPayment]);
        if (partialError) {
          console.error("Error adding partial payment:", partialError);
          alert(`Failed to add partial payment: ${partialError.message}`);
          // Sale and cash flow were added; partial payment failure is non-critical
        }
      }

      // Refresh data
      await fetchData();

      alert("Sale added successfully!");
      setFishType("");
      setCustomer("");
      setUnit("qty");
      setQuantity("");
      setTotalPrice("");
      setAmountPaid("");
    } catch (error) {
      console.error("Unexpected error in handleAddSale:", error);
      alert("An unexpected error occurred while adding sale");
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.5 }}
      className="bg-white p-6 rounded-lg shadow"
    >
      <h2 className="text-3xl font-bold text-secondary mb-4">Sales</h2>

      {/* Two-column layout for Add Form and Sales Table */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        {/* Left Card: Add New Sale Form */}
        <motion.div
          initial={{ scale: 0.9 }}
          animate={{ scale: 1 }}
          className="p-6 bg-gray-50 rounded-lg shadow border"
        >
          <h3 className="text-2xl font-bold text-secondary mb-4">
            Add New Sale
          </h3>
          <form onSubmit={handleAddSale}>
            <div className="mb-4">
              <label className="block text-secondary mb-2">Fish Type</label>
              <select
                value={fishType}
                onChange={(e) => setFishType(e.target.value)}
                className="w-full p-2 border rounded"
                required
              >
                <option value="">Select Fish Type</option>
                {fishTypes.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </div>
            <div className="mb-4">
              <label className="block text-secondary mb-2">Customer</label>
              <input
                type="text"
                placeholder="Enter customer name"
                value={customer}
                onChange={(e) => setCustomer(e.target.value)}
                className="w-full p-2 border rounded"
                required
              />
            </div>
            <div className="mb-4">
              <label className="block text-secondary mb-2">Unit</label>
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
              <label className="block text-secondary mb-2">Quantity</label>
              <input
                type="number"
                placeholder="Enter quantity"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full p-2 border rounded"
                step="0.01"
                required
              />
            </div>
            <div className="mb-4">
              <label className="block text-secondary mb-2">
                Total Price (TZS)
              </label>
              <input
                type="number"
                placeholder="Enter total price"
                value={totalPrice}
                onChange={(e) => setTotalPrice(e.target.value)}
                className="w-full p-2 border rounded"
                step="0.01"
                required
              />
            </div>
            <div className="mb-4">
              <label className="block text-secondary mb-2">
                Amount Paid (TZS)
              </label>
              <input
                type="number"
                placeholder="Enter amount paid"
                value={amountPaid}
                onChange={(e) => setAmountPaid(e.target.value)}
                className="w-full p-2 border rounded"
                step="0.01"
                required
              />
            </div>
            <button
              type="submit"
              className="w-full bg-primary text-white p-2 rounded hover:bg-red-600 transition"
            >
              Add Sale
            </button>
          </form>
        </motion.div>

        {/* Right Card: Sales History Table */}
        <motion.div
          initial={{ scale: 0.9 }}
          animate={{ scale: 1 }}
          className="p-6 bg-gray-50 rounded-lg shadow border"
        >
          <h3 className="text-2xl font-bold text-secondary mb-4">
            Sales History
          </h3>
          <table className="w-full border-collapse">
            <thead>
              <tr className="bg-secondary text-white">
                <th className="p-2 text-left">Fish Type</th>
                <th className="p-2 text-left">Customer</th>
                <th className="p-2 text-left">Quantity</th>
                <th className="p-2 text-left">Total Price</th>
                <th className="p-2 text-left">Amount Paid</th>
                <th className="p-2 text-left">Date</th>
              </tr>
            </thead>
            <tbody>
              {salesList.map((sale) => (
                <motion.tr
                  key={sale.id}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="border-b"
                >
                  <td className="p-2">{sale.fish_type}</td>
                  <td className="p-2">{sale.customer}</td>
                  <td className="p-2">
                    {sale.quantity} {sale.unit}
                  </td>
                  <td className="p-2">
                    TZS{" "}
                    {sale.total_price.toLocaleString("en-TZ", {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </td>
                  <td className="p-2">
                    TZS{" "}
                    {sale.amount_paid.toLocaleString("en-TZ", {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </td>
                  <td className="p-2">
                    {new Date(sale.created_at).toLocaleDateString()}
                  </td>
                </motion.tr>
              ))}
            </tbody>
          </table>
          {salesList.length === 0 && (
            <p className="text-gray-600 mt-4">No sales found.</p>
          )}
        </motion.div>
      </div>
    </motion.div>
  );
}

export default Sales;
