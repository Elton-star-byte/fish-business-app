import React, { useState } from 'react';
import { motion } from 'framer-motion';
import FinancialOverviewReport from './reports/FinancialOverviewReport';
import SalesPerformanceReport from './reports/SalesPerformanceReport';
import SupplierPerformanceReport from './reports/SupplierPerformanceReport';
import MovementReport from './reports/MovementReport';

function Reports() {
  const [activeTab, setActiveTab] = useState('financial');

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.5 }}
      className="bg-white p-6 rounded-lg shadow min-h-screen"
    >
      <h1 className="text-4xl font-bold text-secondary mb-8">Reports</h1>

      {/* Tabs */}
      <div className="flex gap-4 mb-6 border-b">
        <button
          onClick={() => setActiveTab('financial')}
          className={`p-2 font-semibold ${activeTab === 'financial' ? 'border-b-2 border-primary text-primary' : 'text-gray-600'}`}
        >
          Financial Overview
        </button>
        <button
          onClick={() => setActiveTab('sales')}
          className={`p-2 font-semibold ${activeTab === 'sales' ? 'border-b-2 border-primary text-primary' : 'text-gray-600'}`}
        >
          Sales Performance
        </button>
        <button
          onClick={() => setActiveTab('supplier')}
          className={`p-2 font-semibold ${activeTab === 'supplier' ? 'border-b-2 border-primary text-primary' : 'text-gray-600'}`}
        >
          Supplier Performance
        </button>
        <button
          onClick={() => setActiveTab('movement')}
          className={`p-2 font-semibold ${activeTab === 'movement' ? 'border-b-2 border-primary text-primary' : 'text-gray-600'}`}
        >
          Inventory Movement
        </button>
      </div>

      {/* Report Content */}
      <div>
        {activeTab === 'financial' && <FinancialOverviewReport />}
        {activeTab === 'sales' && <SalesPerformanceReport />}
        {activeTab === 'supplier' && <SupplierPerformanceReport />}
        {activeTab === 'movement' && <MovementReport />}
      </div>
    </motion.div>
  );
}

export default Reports;