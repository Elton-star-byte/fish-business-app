import React, { useState, useEffect } from "react";
import { BrowserRouter as Router, Route, Routes, Link } from "react-router-dom";
import { motion } from "framer-motion";

import Dashboard from "./pages/Dashboard";
import Inventory from "./pages/Inventory";
import CashFlow from "./pages/CashFlow";
import Reports from "./pages/Reports";
import Settings from "./pages/Settings";

function App() {
  const [isSidebarOpen, setIsSidebarOpen] = useState(window.innerWidth >= 768);

  // Update isSidebarOpen based on window size
  useEffect(() => {
    const handleResize = () => {
      setIsSidebarOpen(window.innerWidth >= 768);
    };

    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  return (
    <Router>
      <div className="flex h-screen bg-gray-100">
        {/* Sidebar */}
        <motion.aside
          initial={{ x: window.innerWidth >= 768 ? 0 : -250 }}
          animate={{
            x: window.innerWidth >= 768 ? 0 : isSidebarOpen ? 0 : -250,
          }}
          transition={{ duration: 0.5 }}
          className="w-64 bg-secondary text-white p-4 fixed h-full z-10 md:relative md:z-0 md:flex-shrink-0"
        >
          <h1 className="text-2xl font-bold mb-6 text-primary">
            Mbajo MSMK App
          </h1>
          <nav>
            <ul>
              <li>
                <Link
                  to="/"
                  className="block py-2 hover:bg-primary hover:text-secondary transition"
                  onClick={() =>
                    setIsSidebarOpen(window.innerWidth < 768 ? false : true)
                  }
                >
                  Dashboard
                </Link>
              </li>
              <li>
                <Link
                  to="/inventory"
                  className="block py-2 hover:bg-primary hover:text-secondary transition"
                  onClick={() =>
                    setIsSidebarOpen(window.innerWidth < 768 ? false : true)
                  }
                >
                  Inventory
                </Link>
              </li>
              <li>
                <Link
                  to="/cashflow"
                  className="block py-2 hover:bg-primary hover:text-secondary transition"
                  onClick={() =>
                    setIsSidebarOpen(window.innerWidth < 768 ? false : true)
                  }
                >
                  Cash Flow
                </Link>
              </li>
              <li>
                <Link
                  to="/reports"
                  className="block py-2 hover:bg-primary hover:text-secondary transition"
                  onClick={() =>
                    setIsSidebarOpen(window.innerWidth < 768 ? false : true)
                  }
                >
                  Reports
                </Link>
              </li>
              <li>
                <Link
                  to="/settings"
                  className="block py-2 hover:bg-primary hover:text-secondary transition"
                  onClick={() =>
                    setIsSidebarOpen(window.innerWidth < 768 ? false : true)
                  }
                >
                  Settings
                </Link>
              </li>
            </ul>
          </nav>
        </motion.aside>

        {/* Main content */}
        <div className="flex-1 flex flex-col">
          <button
            className="md:hidden p-4 text-secondary focus:outline-none"
            onClick={() => setIsSidebarOpen(!isSidebarOpen)}
          >
            <svg
              className="w-6 h-6"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                d="M4 6h16M4 12h16M4 18h16"
              />
            </svg>
          </button>
          <main className="flex-1 p-6 overflow-auto">
            <Routes>
              <Route path="/" element={<Dashboard />} />
              <Route path="/inventory" element={<Inventory />} />
              <Route path="/cashflow" element={<CashFlow />} />
              <Route path="/reports" element={<Reports />} />
              <Route path="/settings" element={<Settings />} />
            </Routes>
          </main>
        </div>
      </div>
    </Router>
  );
}

export default App;
