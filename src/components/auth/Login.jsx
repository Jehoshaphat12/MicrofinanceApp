import Icon from "../common/Icon";
import { styles } from "../../utils/styles";

export default function Login({ form, setForm, onLogin }) {
  return (
    <div style={styles.loginPage}>
      <div style={styles.loginCard} className="login-card-wrap">
        <div style={styles.loginLogo}>
          <div className="login-logo-wrap" style={{ display: "flex", alignItems: "center" }}>
          <span style={styles.loginLogoMango}>
            <img src="/rant_logo_2.png" alt="Rant Services Investments" style={{ marginRight: 10, width: 50, height: "auto" }} />
          </span>
          <span style={styles.loginLogoMango}>Rant</span>
          <span style={styles.loginLogoO}>Services</span>
          </div>
          <span style={{fontSize: 14, letterSpacing: 8, fontWeight: 500}}>Investments</span>
        </div>

        <p style={styles.loginSubtitle}>Microfinance Management System</p>

        {form.error && (
          <div style={styles.loginError}>
            <Icon name="alert" size={16} />
            <span style={{ marginLeft: 8 }}>{form.error}</span>
          </div>
        )}

        <div style={{ marginBottom: 12 }}>
          <input
            style={styles.input}
            placeholder="Username"
            value={form.user}
            autoComplete="username"
            onChange={e => setForm(f => ({ ...f, user: e.target.value, error: "" }))}
            onKeyDown={e => e.key === "Enter" && onLogin()}
          />
        </div>

        <div style={{ marginBottom: 20 }}>
          <input
            style={styles.input}
            type="password"
            placeholder="Password"
            value={form.pass}
            autoComplete="current-password"
            onChange={e => setForm(f => ({ ...f, pass: e.target.value, error: "" }))}
            onKeyDown={e => e.key === "Enter" && onLogin()}
          />
        </div>

        <button
          style={{ ...styles.btnPrimary, width: "100%", justifyContent: "center", padding: "12px 20px", fontSize: 15 }}
          onClick={onLogin}
        >
          Sign In
        </button>

        <p style={{ color: "#6b7280", fontSize: 13, marginTop: 16, textAlign: "center" }}>
          Default: demo@rant.com / password
        </p>

        <p style={{ color: "#9ca3af", fontSize: 12, marginTop: 10, textAlign: "center", letterSpacing: 0.4 }}>
          Built by <strong style={{ color: "#6b7280", fontWeight: 700 }}>Rant Services</strong>
        </p>
      </div>
    </div>
  );
}
