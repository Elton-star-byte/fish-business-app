import React, { useState, useEffect } from "react";
import { motion } from "framer-motion";
import supabase from '../supabaseClient';

function Settings() {
  const [fishTypes, setFishTypes] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [notificationSettings, setNotificationSettings] = useState([]);
  const [showFishModal, setShowFishModal] = useState(false);
  const [showSupplierModal, setShowSupplierModal] = useState(false);
  const [showResetModal, setShowResetModal] = useState(false);
  const [editingFish, setEditingFish] = useState(null);
  const [editingSupplier, setEditingSupplier] = useState(null);
  const [fishName, setFishName] = useState("");
  const [supplierName, setSupplierName] = useState("");
  const [supplierContact, setSupplierContact] = useState("");

  const fetchData = async () => {
    try {
      // Fetch fish types
      const { data: fishData, error: fishError } = await supabase
        .from("fish_types")
        .select("*")
        .order("name", { ascending: true });
      if (fishError) {
        console.error("Error fetching fish types:", fishError);
        alert(`Failed to fetch fish types: ${fishError.message}`);
        return;
      }
      setFishTypes(fishData || []);

      // Fetch suppliers
      const { data: supplierData, error: supplierError } = await supabase
        .from("suppliers")
        .select("*")
        .order("name", { ascending: true });
      if (supplierError) {
        console.error("Error fetching suppliers:", supplierError);
        alert(`Failed to fetch suppliers: ${supplierError.message}`);
        return;
      }
      setSuppliers(supplierData || []);

      // Fetch notification settings
      const { data: notificationData, error: notificationError } = await supabase
        .from("notification_settings")
        .select("*");
      if (notificationError) {
        console.error("Error fetching notification settings:", notificationError);
        alert(`Failed to fetch notification settings: ${notificationError.message}`);
        return;
      }
      setNotificationSettings(notificationData || []);
    } catch (error) {
      console.error("Unexpected error in fetchData:", error);
      alert("An unexpected error occurred while fetching data");
    }
  };

  useEffect(() => {
    fetchData();

    // Real-time subscriptions
    const fishTypesSubscription = supabase
      .channel("fish_types_changes")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "fish_types" },
        () => {
          fetchData();
        },
      )
      .subscribe();

    const suppliersSubscription = supabase
      .channel("suppliers_changes")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "suppliers" },
        () => {
          fetchData();
        },
      )
      .subscribe();

    const notificationSettingsSubscription = supabase
      .channel("notification_settings_changes")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "notification_settings" },
        () => {
          fetchData();
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(fishTypesSubscription);
      supabase.removeChannel(suppliersSubscription);
      supabase.removeChannel(notificationSettingsSubscription);
    };
  }, []);

  const handleSaveFishType = async () => {
    if (!fishName.trim()) {
      alert("Please enter a fish type name");
      return;
    }
    try {
      if (editingFish) {
        // Edit fish type
        const { error } = await supabase
          .from("fish_types")
          .update({ name: fishName.trim() })
          .eq("id", editingFish.id);
        if (error) {
          console.error("Error updating fish type:", error);
          alert(`Failed to update fish type: ${error.message}`);
          return;
        }
        alert("Fish type updated successfully!");
      } else {
        // Add fish type
        const { error } = await supabase
          .from("fish_types")
          .insert([
            { name: fishName.trim(), created_at: new Date().toISOString() },
          ]);
        if (error) {
          console.error("Error adding fish type:", error);
          alert(`Failed to add fish type: ${error.message}`);
          return;
        }
        alert("Fish type added successfully!");
      }
      setShowFishModal(false);
      setEditingFish(null);
      setFishName("");
      await fetchData(); // Refresh data
    } catch (error) {
      console.error("Unexpected error in handleSaveFishType:", error);
      alert("An unexpected error occurred while saving fish type");
    }
  };

  const handleEditFish = (fish) => {
    setEditingFish(fish);
    setFishName(fish.name);
    setShowFishModal(true);
  };

  const handleDeleteFish = async (id) => {
    if (!window.confirm("Are you sure you want to delete this fish type?"))
      return;
    try {
      const { error } = await supabase.from("fish_types").delete().eq("id", id);
      if (error) {
        console.error("Error deleting fish type:", error);
        alert(`Failed to delete fish type: ${error.message}`);
        return;
      }
      alert("Fish type deleted successfully!");
      await fetchData(); // Refresh data
    } catch (error) {
      console.error("Unexpected error in handleDeleteFish:", error);
      alert("An unexpected error occurred while deleting fish type");
    }
  };

  const handleSaveSupplier = async () => {
    if (!supplierName.trim() || !supplierContact.trim()) {
      alert("Please enter both name and contact");
      return;
    }
    try {
      if (editingSupplier) {
        // Edit supplier
        const { error } = await supabase
          .from("suppliers")
          .update({
            name: supplierName.trim(),
            contact: supplierContact.trim(),
          })
          .eq("id", editingSupplier.id);
        if (error) {
          console.error("Error updating supplier:", error);
          alert(`Failed to update supplier: ${error.message}`);
          return;
        }
        alert("Supplier updated successfully!");
      } else {
        // Add supplier
        const { error } = await supabase.from("suppliers").insert([
          {
            name: supplierName.trim(),
            contact: supplierContact.trim(),
            created_at: new Date().toISOString(),
          },
        ]);
        if (error) {
          console.error("Error adding supplier:", error);
          alert(`Failed to add supplier: ${error.message}`);
          return;
        }
        alert("Supplier added successfully!");
      }
      setShowSupplierModal(false);
      setEditingSupplier(null);
      setSupplierName("");
      setSupplierContact("");
      await fetchData(); // Refresh data
    } catch (error) {
      console.error("Unexpected error in handleSaveSupplier:", error);
      alert("An unexpected error occurred while saving supplier");
    }
  };

  const handleEditSupplier = (supplier) => {
    setEditingSupplier(supplier);
    setSupplierName(supplier.name);
    setSupplierContact(supplier.contact);
    setShowSupplierModal(true);
  };

  const handleDeleteSupplier = async (id) => {
    if (!window.confirm("Are you sure you want to delete this supplier?"))
      return;
    try {
      const { error } = await supabase.from("suppliers").delete().eq("id", id);
      if (error) {
        console.error("Error deleting supplier:", error);
        alert(`Failed to delete supplier: ${error.message}`);
        return;
      }
      alert("Supplier deleted successfully!");
      await fetchData(); // Refresh data
    } catch (error) {
      console.error("Unexpected error in handleDeleteSupplier:", error);
      alert("An unexpected error occurred while deleting supplier");
    }
  };

  const handleFactoryReset = async () => {
    if (
      !window.confirm(
        "Warning: This will clear all data in fish_types, suppliers, fish_inventory, partially_paid_transactions, cash_flow, and notification_settings. Are you sure? This action cannot be undone.",
      )
    )
      return;
    try {
      await supabase.from("fish_types").delete().neq("id", 0);
      await supabase.from("suppliers").delete().neq("id", 0);
      await supabase.from("fish_inventory").delete().neq("id", 0);
      await supabase.from("partially_paid_transactions").delete().neq("id", 0);
      await supabase.from("cash_flow").delete().neq("id", 0);
      await supabase.from("notification_settings").delete().neq("id", 0);
      alert("Factory reset completed! All data cleared.");
      setShowResetModal(false);
      await fetchData(); // Refresh data
    } catch (error) {
      console.error("Unexpected error in handleFactoryReset:", error);
      alert("An unexpected error occurred during factory reset");
    }
  };

  const handleUpdateNotificationSetting = async (settingName, isEnabled, thresholdValue) => {
    try {
      const updates = { is_enabled: isEnabled };
      if (thresholdValue !== undefined) {
        if (isNaN(thresholdValue) || thresholdValue < 0) {
          alert(`Invalid threshold value for ${settingName}`);
          return;
        }
        updates.threshold_value = parseFloat(thresholdValue);
      }
      const { error } = await supabase
        .from("notification_settings")
        .update(updates)
        .eq("setting_name", settingName);
      if (error) {
        console.error(`Error updating ${settingName}:`, error);
        alert(`Failed to update ${settingName}: ${error.message}`);
        return;
      }
      alert(`${settingName.replace(/_/g, ' ')} updated successfully!`);
      await fetchData(); // Refresh data
    } catch (error) {
      console.error(`Unexpected error in handleUpdateNotificationSetting for ${settingName}:`, error);
      alert(`An unexpected error occurred while updating ${settingName}`);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.5 }}
      className="bg-white p-6 rounded-lg shadow"
    >
      <h2 className="text-3xl font-bold text-secondary mb-6">Settings</h2>

      {/* Three-column layout for Manage Fish Types, Suppliers, and Notifications */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
        {/* Left Card: Manage Fish Types */}
        <motion.div
          initial={{ scale: 0.9 }}
          animate={{ scale: 1 }}
          className="p-6 bg-gray-50 rounded-lg shadow border"
        >
          <div className="flex justify-between items-center mb-4">
            <h3 className="text-2xl font-bold text-secondary">
              Manage Fish Types
            </h3>
            <button
              onClick={() => {
                setEditingFish(null);
                setFishName("");
                setShowFishModal(true);
              }}
              className="bg-primary text-white px-4 py-2 rounded hover:bg-red-600 transition"
            >
              Add Fish Type
            </button>
          </div>
          <table className="w-full border-collapse">
            <thead>
              <tr className="bg-secondary text-white">
                <th className="p-2 text-left">Fish Name</th>
                <th className="p-2 text-left">Actions</th>
              </tr>
            </thead>
            <tbody>
              {fishTypes.map((fish) => (
                <motion.tr
                  key={fish.id}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="border-b"
                >
                  <td className="p-2">{fish.name}</td>
                  <td className="p-2">
                    <button
                      onClick={() => handleEditFish(fish)}
                      className="bg-blue-500 text-white p-1 rounded mr-2 hover:bg-blue-600 transition"
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => handleDeleteFish(fish.id)}
                      className="bg-red-500 text-white p-1 rounded hover:bg-red-600 transition"
                    >
                      Delete
                    </button>
                  </td>
                </motion.tr>
              ))}
            </tbody>
          </table>
          {fishTypes.length === 0 && (
            <p className="text-gray-600 mt-4">No fish types found.</p>
          )}
        </motion.div>

        {/* Middle Card: Manage Suppliers */}
        <motion.div
          initial={{ scale: 0.9 }}
          animate={{ scale: 1 }}
          className="p-6 bg-gray-50 rounded-lg shadow border"
        >
          <div className="flex justify-between items-center mb-4">
            <h3 className="text-2xl font-bold text-secondary">
              Manage Suppliers
            </h3>
            <button
              onClick={() => {
                setEditingSupplier(null);
                setSupplierName("");
                setSupplierContact("");
                setShowSupplierModal(true);
              }}
              className="bg-primary text-white px-4 py-2 rounded hover:bg-red-600 transition"
            >
              Add Supplier
            </button>
          </div>
          <table className="w-full border-collapse">
            <thead>
              <tr className="bg-secondary text-white">
                <th className="p-2 text-left">Supplier Name</th>
                <th className="p-2 text-left">Contact</th>
                <th className="p-2 text-left">Actions</th>
              </tr>
            </thead>
            <tbody>
              {suppliers.map((sup) => (
                <motion.tr
                  key={sup.id}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="border-b"
                >
                  <td className="p-2">{sup.name}</td>
                  <td className="p-2">{sup.contact}</td>
                  <td className="p-2">
                    <button
                      onClick={() => handleEditSupplier(sup)}
                      className="bg-blue-500 text-white p-1 rounded mr-2 hover:bg-blue-600 transition"
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => handleDeleteSupplier(sup.id)}
                      className="bg-red-500 text-white p-1 rounded hover:bg-red-600 transition"
                    >
                      Delete
                    </button>
                  </td>
                </motion.tr>
              ))}
            </tbody>
          </table>
          {suppliers.length === 0 && (
            <p className="text-gray-600 mt-4">No suppliers found.</p>
          )}
        </motion.div>

        {/* Right Card: Manage Notifications */}
        <motion.div
          initial={{ scale: 0.9 }}
          animate={{ scale: 1 }}
          className="p-6 bg-gray-50 rounded-lg shadow border"
        >
          <h3 className="text-2xl font-bold text-secondary mb-4">
            Manage Notifications
          </h3>
          <div className="space-y-4">
            {[
              {
                name: "negative_net_profit",
                label: "Negative Daily Net Profit",
                hasThreshold: false,
              },
              {
                name: "high_customer_balances_amount",
                label: "High Customer Balances (TZS)",
                hasThreshold: true,
                type: "number",
                min: 0,
                step: 1000,
                placeholder: "Enter amount in TZS",
              },
              {
                name: "high_customer_balances_percent",
                label: "High Customer Balances (% of Capital)",
                hasThreshold: true,
                type: "number",
                min: 0,
                max: 100,
                step: 0.1,
                placeholder: "Enter percentage",
                format: (value) => `${(value * 100).toFixed(1)}%`,
                parse: (value) => parseFloat(value) / 100,
              },
              {
                name: "overdue_payments",
                label: "Overdue Partial Payments (Days)",
                hasThreshold: true,
                type: "number",
                min: 1,
                step: 1,
                placeholder: "Enter days",
              },
              {
                name: "low_inventory",
                label: "Low Inventory (Units)",
                hasThreshold: true,
                type: "number",
                min: 0,
                step: 1,
                placeholder: "Enter units",
              },
              {
                name: "significant_capital_change",
                label: "Significant Capital Change (%)",
                hasThreshold: true,
                type: "number",
                min: 0,
                max: 100,
                step: 0.1,
                placeholder: "Enter percentage",
                format: (value) => `${(value * 100).toFixed(1)}%`,
                parse: (value) => parseFloat(value) / 100,
              },
              {
                name: "data_inconsistencies",
                label: "Data Inconsistencies",
                hasThreshold: false,
              },
            ].map((setting) => {
              const settingData = notificationSettings.find(
                (s) => s.setting_name === setting.name,
              ) || { is_enabled: true, threshold_value: null };
              return (
                <div key={setting.name} className="flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <input
                      type="checkbox"
                      checked={settingData.is_enabled}
                      onChange={(e) =>
                        handleUpdateNotificationSetting(
                          setting.name,
                          e.target.checked,
                          settingData.threshold_value,
                        )
                      }
                      className="h-4 w-4 text-primary focus:ring-primary border-gray-300 rounded"
                    />
                    <label className="text-secondary">
                      {setting.label}
                    </label>
                  </div>
                  {setting.hasThreshold && (
                    <input
                      type={setting.type}
                      value={
                        setting.format
                          ? setting.format(settingData.threshold_value || 0)
                          : settingData.threshold_value || ""
                      }
                      onChange={(e) => {
                        const value = setting.parse
                          ? setting.parse(e.target.value)
                          : parseFloat(e.target.value);
                        handleUpdateNotificationSetting(
                          setting.name,
                          settingData.is_enabled,
                          value,
                        );
                      }}
                      disabled={!settingData.is_enabled}
                      className="w-32 p-2 border rounded text-secondary"
                      placeholder={setting.placeholder}
                      min={setting.min}
                      max={setting.max}
                      step={setting.step}
                    />
                  )}
                </div>
              );
            })}
          </div>
        </motion.div>
      </div>

      {/* Bottom: Factory Reset */}
      <motion.div
        initial={{ scale: 0.9 }}
        animate={{ scale: 1 }}
        className="p-6 bg-gray-50 rounded-lg shadow border"
      >
        <div className="flex justify-between items-center">
          <h3 className="text-2xl font-bold text-secondary">Factory Reset</h3>
          <button
            onClick={() => setShowResetModal(true)}
            className="bg-red-500 text-white px-4 py-2 rounded hover:bg-red-600 transition"
          >
            Factory Reset
          </button>
        </div>
      </motion.div>

      {/* Fish Type Modal */}
      {showFishModal && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50"
          onClick={() => setShowFishModal(false)}
        >
          <motion.div
            initial={{ scale: 0.9 }}
            animate={{ scale: 1 }}
            className="bg-white p-6 rounded-lg shadow-lg max-w-md w-full mx-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-xl font-bold text-secondary mb-4">
              {editingFish ? "Edit Fish Type" : "Add Fish Type"}
            </h3>
            <input
              type="text"
              placeholder="Enter fish type name"
              value={fishName}
              onChange={(e) => setFishName(e.target.value)}
              className="w-full p-2 border rounded mb-4"
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => {
                  setShowFishModal(false);
                  setEditingFish(null);
                  setFishName("");
                }}
                className="bg-gray-500 text-white px-4 py-2 rounded hover:bg-gray-600 transition"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveFishType}
                className="bg-primary text-white px-4 py-2 rounded hover:bg-red-600 transition"
              >
                Save Fish Type
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}

      {/* Supplier Modal */}
      {showSupplierModal && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50"
          onClick={() => setShowSupplierModal(false)}
        >
          <motion.div
            initial={{ scale: 0.9 }}
            animate={{ scale: 1 }}
            className="bg-white p-6 rounded-lg shadow-lg max-w-md w-full mx-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-xl font-bold text-secondary mb-4">
              {editingSupplier ? "Edit Supplier" : "Add Supplier"}
            </h3>
            <input
              type="text"
              placeholder="Enter supplier name"
              value={supplierName}
              onChange={(e) => setSupplierName(e.target.value)}
              className="w-full p-2 border rounded mb-4"
            />
            <input
              type="text"
              placeholder="Enter contact"
              value={supplierContact}
              onChange={(e) => setSupplierContact(e.target.value)}
              className="w-full p-2 border rounded mb-4"
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => {
                  setShowSupplierModal(false);
                  setEditingSupplier(null);
                  setSupplierName("");
                  setSupplierContact("");
                }}
                className="bg-gray-500 text-white px-4 py-2 rounded hover:bg-gray-600 transition"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveSupplier}
                className="bg-primary text-white px-4 py-2 rounded hover:bg-red-600 transition"
              >
                Save Supplier
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}

      {/* Factory Reset Modal */}
      {showResetModal && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50"
          onClick={() => setShowResetModal(false)}
        >
          <motion.div
            initial={{ scale: 0.9 }}
            animate={{ scale: 1 }}
            className="bg-white p-6 rounded-lg shadow-lg max-w-md w-full mx-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-xl font-bold text-secondary mb-4">
              Factory Reset Warning
            </h3>
            <p className="text-gray-600 mb-4">
              This will clear all data in fish_types, suppliers, fish_inventory,
              partially_paid_transactions, cash_flow, and notification_settings.
              This action cannot be undone. Are you sure?
            </p>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setShowResetModal(false)}
                className="bg-gray-500 text-white px-4 py-2 rounded hover:bg-gray-600 transition"
              >
                Cancel
              </button>
              <button
                onClick={handleFactoryReset}
                className="bg-red-500 text-white px-4 py-2 rounded hover:bg-red-600 transition"
              >
                Confirm Reset
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </motion.div>
  );
}

export default Settings;