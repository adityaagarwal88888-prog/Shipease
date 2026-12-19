
import { useAuth } from "../../context/AuthContext";
import NotificationBell from "../NotificationBell";

function DashboardHeader({ title, description, action }) {
  const { user } = useAuth();

  const firstName = user?.name?.split(" ")[0] || "Customer";

  return (
    <header className="dashboard-header">
      <div className="header-heading">
        <div className="header-eyebrow">
          SHIPEASE / {(user?.role || "CUSTOMER").toUpperCase()} PORTAL
        </div>

        <h1>{title || "Overview"}</h1>

        <p>
          {description || "Manage and track your shipments."}
        </p>
      </div>

      <div className="header-actions">
        {action && (
          <div className="header-primary-action">
            {action}
          </div>
        )}

        <NotificationBell />

        <div className="header-greeting">
          <span>WELCOME BACK</span>
          <strong>{firstName}</strong>
        </div>
      </div>
    </header>
  );
}

export default DashboardHeader;
