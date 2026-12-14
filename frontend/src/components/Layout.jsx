import { useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { Sun, Moon, Menu, X, LogOut, Store } from "lucide-react";
import { useApp } from "../context/AppContext";
import { useTheme } from "../context/ThemeContext";
import "./Layout.css";

const destinations = [
  ["/", "Today"],
  ["/billing", "Billing"],
  ["/inventory", "Stock"],
  ["/reorders", "Replenish"],
  ["/purchases", "Purchases"],
  ["/transactions", "Transactions"],
  ["/analytics", "Forecasts"],
];

export default function Layout() {
  const { theme, toggleTheme } = useTheme();
  const { logout, user } = useApp();
  const [open, setOpen] = useState(false);
  const menu = useRef(null);
  const { pathname } = useLocation();

  useEffect(() => {
    setOpen(false);
    window.scrollTo(0, 0);
    document.title = (destinations.find(([path]) => path === pathname)?.[1] || "Shop") + " · RetailFlow";
  }, [pathname]);

  return (
    <div
      className="shop"
      onKeyDown={(event) => {
        if (open && event.key === "Escape") {
          setOpen(false);
          menu.current.focus();
        }
      }}
    >
      <header className="shop-bar">
        <div className="shop-inner">
          <Link to="/" className="shop-mark" onClick={() => setOpen(false)}>
            <Store size={26} />
            RetailFlow
          </Link>
          <button
            ref={menu}
            className="shop-menu"
            aria-controls="shop-nav"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
            aria-label={open ? "Close menu" : "Open menu"}
          >
            {open ? <X /> : <Menu />}
          </button>
          <nav id="shop-nav" aria-label="Shop" className={open ? "expanded" : ""}>
            {destinations.map(([path, label]) => (
              <NavLink key={path} end to={path} onClick={() => setOpen(false)}>
                {label}
              </NavLink>
            ))}
          </nav>
          <div className="shop-tools">
            <span>{user.businessName || user.email}</span>
            <button
              onClick={toggleTheme}
              aria-label={"Switch to " + (theme === "dark" ? "light" : "dark") + " theme"}
            >
              {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            <button onClick={logout} title="Sign out" aria-label="Sign out">
              <LogOut size={18} />
            </button>
          </div>
        </div>
      </header>
      <main className="shop-main">
        <Outlet />
      </main>
    </div>
  );
}
