
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import AuthLayout from "../components/auth/AuthLayout";
import AuthFormField from "../components/auth/AuthFormField";

function Register() {
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    phone: "",
    password: "",
  });

  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const { register } = useAuth();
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

      await register({
        name: formData.name.trim(),
        email: formData.email.trim(),
        phone: formData.phone.trim(),
        password: formData.password,
      });

      navigate("/customer");
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to create your account. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout pageLabel="NEW ACCOUNT">
      <div className="login-form-wrap">
        <div className="form-index">
          GET STARTED / 02
        </div>

        <h2>
          Create account<span>.</span>
        </h2>

        <p className="form-intro">
          Join ShipEase and manage your shipments
          from one connected workspace.
        </p>

        {error && (
          <div className="login-error" role="alert">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <AuthFormField
            label="FULL NAME"
            name="name"
            placeholder="Enter your full name"
            value={formData.name}
            onChange={handleChange}
            autoComplete="name"
          />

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
            label="PHONE NUMBER"
            name="phone"
            type="tel"
            placeholder="Enter your phone number"
            value={formData.phone}
            onChange={handleChange}
            autoComplete="tel"
          />

          <AuthFormField
            label="PASSWORD"
            name="password"
            type="password"
            placeholder="Create a password"
            value={formData.password}
            onChange={handleChange}
            autoComplete="new-password"
          />

          <button
            className="login-submit"
            type="submit"
            disabled={submitting}
          >
            <span>
              {submitting
                ? "CREATING ACCOUNT..."
                : "CREATE SHIPEASE ACCOUNT"}
            </span>

            <span className="submit-arrow">↗</span>
          </button>
        </form>

        <div className="register-prompt">
          <span>Already have an account?</span>

          <Link to="/login">
            Sign in ↗
          </Link>
        </div>
      </div>
    </AuthLayout>
  );
}

export default Register;
