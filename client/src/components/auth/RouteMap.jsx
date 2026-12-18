
function RouteMap() {
  return (
    <div className="route-art route-visual">
      <div className="route-visual-header">
        <span>LIVE NETWORK / INDIA</span>
        <span>REF. SHP-001</span>
      </div>

      <svg
        viewBox="0 0 520 180"
        className="route-map"
        role="img"
        aria-label="Illustrative route from Pune to Delhi"
      >
        <defs>
          <pattern
            id="routeGrid"
            width="20"
            height="20"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M20 0 L0 0 0 20"
              fill="none"
              stroke="#e9e9e9"
              strokeWidth="0.7"
            />
          </pattern>
        </defs>

        <rect width="520" height="180" fill="url(#routeGrid)" />

        <path
          d="M55 125 L145 125 L205 70 L315 70 L385 112 L465 112"
          fill="none"
          stroke="#244be8"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />

        <path
          d="M55 125 L145 125 L205 70 L315 70 L385 112 L465 112"
          fill="none"
          stroke="#244be8"
          strokeWidth="7"
          strokeDasharray="2 15"
          opacity="0.2"
        />

        <circle cx="55" cy="125" r="7" fill="#244be8" />

        <circle
          cx="205"
          cy="70"
          r="5"
          fill="white"
          stroke="#244be8"
          strokeWidth="2"
        />

        <circle
          cx="385"
          cy="112"
          r="5"
          fill="white"
          stroke="#244be8"
          strokeWidth="2"
        />

        <rect x="458" y="105" width="14" height="14" fill="#111" />

        <g fontSize="11" fill="#111" fontWeight="bold">
          <text x="55" y="153">PUNE</text>
          <text x="465" y="139" textAnchor="end">DELHI</text>
        </g>

        <g fontSize="10" fill="#777">
          <text x="205" y="49">NASHIK</text>
          <text x="385" y="94">JAIPUR</text>
        </g>
      </svg>

      <div className="route-visual-footer">
        <span>WESTERN REGION</span>
        <span className="route-status">
          <i /> NETWORK CONNECTED
        </span>
      </div>
    </div>
  );
}

export default RouteMap;
