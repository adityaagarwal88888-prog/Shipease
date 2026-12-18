
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import AuthLayout from "../components/auth/AuthLayout";
import AuthFormField from "../components/auth/AuthFormField";

function Login() {
  const [formData, setFormData] = useState({
    email: "",
    password: "",
  });

  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const { login } = useAuth();
  const navigate = useNavigate();

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    try {
      setSubmitting(true);

      const loggedInUser = await login(
        formData.email.trim(),
        formData.password
      );

      const routes = {
        customer: "/customer",
        manager: "/manager",
        admin: "/manager",
        driver: "/driver",
      };

      navigate(routes[loggedInUser.role] || "/login");
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to sign in. Please check your credentials."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout pageLabel="ACCOUNT ACCESS">
      <div className="login-form-wrap">
        <div className="form-index">
          WELCOME BACK / 01
        </div>

        <h2>
          Sign in<span>.</span>
        </h2>

        <p className="form-intro">
          Access your workspace and keep
          your shipments moving.
        </p>

        {error && (
          <div className="login-error" role="alert">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <AuthFormField
            label="EMAIL ADDRESS"
            name="email"
            type="email"
            placeholder="name@company.com"
            value={formData.email}
            onChange={handleChange}
            autoComplete="email"
          />

          <AuthFormField
            label="PASSWORD"
            name="password"
            type="password"
            placeholder="Enter your password"
            value={formData.password}
            onChange={handleChange}
            autoComplete="current-password"
          />

          <button
            className="login-submit"
            type="submit"
            disabled={submitting}
          >
            <span>
              {submitting
                ? "AUTHENTICATING..."
                : "SIGN IN TO SHIPEASE"}
            </span>

            <span className="submit-arrow">↗</span>
          </button>
        </form>

        <div className="register-prompt">
          <span>New to ShipEase?</span>

          <Link to="/register">
            Create an account ↗
          </Link>
        </div>
      </div>
    </AuthLayout>
  );
}

export default Login;
