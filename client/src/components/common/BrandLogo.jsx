
import { Link } from "react-router-dom";

function BrandLogo() {
  return (
    <Link to="/login" className="wordmark">
      <span className="wordmark-symbol">S.</span>
      SHIPEASE
    </Link>
  );
}

export default BrandLogo;
