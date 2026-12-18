
import { NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";

function Sidebar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  const navigation = user?.role === "driver"
    ? [{ label: "Assigned shipments", path: "/driver", icon: "□" }]
    : ["manager", "admin"].includes(user?.role)
      ? [
    { label: "Shipments", path: "/manager", icon: "◫" },
    { label: "Analytics", path: "/manager/analytics", icon: "▥" }
  ]
      : [
        { label: "Overview", path: "/customer", icon: "◫" },
        { label: "My Shipments", path: "/customer/shipments", icon: "□" },
        { label: "Track Shipment", path: "/customer/track", icon: "⌖" },
      ];

  return (
    <aside className="dashboard-sidebar">
      <div className="sidebar-brand">
        <span className="wordmark-symbol">S.</span>
        <span>SHIPEASE</span>
      </div>

      <div className="sidebar-section-label">
        WORKSPACE
      </div>

      <nav className="sidebar-navigation">
        {navigation.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            end={item.path === "/customer"}
            className={({ isActive }) =>
              `sidebar-link ${isActive ? "active" : ""}`
            }
          >
            <span className="sidebar-icon">{item.icon}</span>
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="sidebar-bottom">
        <div className="sidebar-user">
          <div className="user-avatar">
            {user?.name?.charAt(0).toUpperCase() || "U"}
          </div>

          <div className="user-details">
            <strong>{user?.name || "Customer"}</strong>
            <span>{user?.role ? `${user.role[0].toUpperCase()}${user.role.slice(1)} Account` : "Account"}</span>
          </div>
        </div>

        <button
          className="sidebar-logout"
          onClick={handleLogout}
        >
          <span>↗</span>
          Sign out
        </button>
      </div>
    </aside>
  );
}

export default Sidebar;
