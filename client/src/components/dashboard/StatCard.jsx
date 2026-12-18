
function StatCard({ label, value, description, icon, accent = false }) {
  return (
    <article className={`stat-card ${accent ? "stat-card-accent" : ""}`}>
      <div className="stat-card-top">
        <span className="stat-card-label">{label}</span>
        <span className="stat-card-icon">{icon}</span>
      </div>

      <div className="stat-card-value">
        {value ?? 0}
      </div>

      {description && (
        <p className="stat-card-description">
          {description}
        </p>
      )}
    </article>
  );
}

export default StatCard;
