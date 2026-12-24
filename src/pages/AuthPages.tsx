import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useStore } from '../context/StoreContext';
import { isValidIndianMobile } from '../lib/format';

export function LoginPage() {
  const { loginCustomer, showToast } = useStore();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await loginCustomer(email.trim(), password);
      showToast('Signed in successfully.');
      navigate('/account');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 sm:px-6 py-16">
      <div className="border border-slate-200 rounded-xl p-7 sm:p-8 bg-white">
        <p className="text-xs font-medium text-[#14365D] mb-1">Customer Sign In</p>
        <h1 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900 mb-2">
          Sign In to Your Account
        </h1>
        <p className="text-sm text-slate-600 mb-6">
          Use your email and password. You can also place orders directly as a guest at checkout.
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Email Address</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full border border-slate-200 rounded-lg px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#14365D]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Password</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              className="w-full border border-slate-200 rounded-lg px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#14365D]"
            />
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full px-5 py-3 text-sm font-medium text-white bg-[#14365D] hover:bg-[#0E2744] disabled:bg-slate-400 rounded-lg transition-colors"
          >
            {loading ? 'Signing In...' : 'Sign In'}
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-slate-100 flex items-center justify-between text-xs">
          <Link to="/register" className="text-[#14365D] font-medium hover:underline">
            Create an Account
          </Link>
          <Link to="/forgot-password" className="text-slate-600 hover:text-slate-900">
            Forgot Password?
          </Link>
        </div>
      </div>
    </div>
  );
}

export function RegisterPage() {
  const { registerCustomer, showToast } = useStore();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!isValidIndianMobile(mobile)) {
      setError('Please enter a valid 10-digit Indian mobile number.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }

    setLoading(true);
    try {
      await registerCustomer({
        fullName: fullName.trim(),
        email: email.trim(),
        mobile: mobile.trim(),
        password,
      });
      showToast('Account created and activated.');
      navigate('/account');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to register.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 sm:px-6 py-16">
      <div className="border border-slate-200 rounded-xl p-7 sm:p-8 bg-white">
        <p className="text-xs font-medium text-[#14365D] mb-1">New Customer</p>
        <h1 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900 mb-2">
          Create Account
        </h1>
        <p className="text-sm text-slate-600 mb-6">
          Your account activates immediately with no OTP verification needed.
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Full Name</label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Your full name"
              className="w-full border border-slate-200 rounded-lg px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#14365D]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Email Address</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full border border-slate-200 rounded-lg px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#14365D]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              10-Digit Mobile Number
            </label>
            <input
              type="tel"
              required
              maxLength={10}
              value={mobile}
              onChange={(e) => setMobile(e.target.value.replace(/\D/g, ''))}
              placeholder="98XXXXXXXX"
              className="w-full border border-slate-200 rounded-lg px-3.5 py-2.5 text-sm tabular-nums focus:outline-none focus:border-[#14365D]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Password (minimum 8 characters)
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Create a password"
              className="w-full border border-slate-200 rounded-lg px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#14365D]"
            />
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full px-5 py-3 text-sm font-medium text-white bg-[#14365D] hover:bg-[#0E2744] disabled:bg-slate-400 rounded-lg transition-colors"
          >
            {loading ? 'Creating Account...' : 'Register Account'}
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-slate-100 text-center text-xs text-slate-600">
          Already have an account?{' '}
          <Link to="/login" className="text-[#14365D] font-medium hover:underline">
            Sign In
          </Link>
        </div>
      </div>
    </div>
  );
}

export function ForgotPasswordPage() {
  return (
    <div className="max-w-md mx-auto px-4 sm:px-6 py-16">
      <div className="border border-slate-200 rounded-xl p-7 sm:p-8 bg-white">
        <p className="text-xs font-medium text-[#14365D] mb-1">Account Help</p>
        <h1 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900 mb-3">
          Need Help Accessing Your Account?
        </h1>
        <p className="text-sm text-slate-600 leading-relaxed mb-6">
          If you forgot your password or need assistance retrieving an existing order, reach out to our support team via the Contact page with your registered email and mobile number. You can also continue shopping and placing orders without signing in.
        </p>

        <div className="flex flex-col sm:flex-row gap-3">
          <Link
            to="/contact"
            className="flex-1 text-center px-5 py-2.5 text-sm font-medium text-white bg-[#14365D] hover:bg-[#0E2744] rounded-lg transition-colors"
          >
            Contact Support
          </Link>
          <Link
            to="/login"
            className="flex-1 text-center px-5 py-2.5 text-sm font-medium text-slate-700 border border-slate-200 hover:bg-[#F7F8FA] rounded-lg transition-colors"
          >
            Back to Sign In
          </Link>
        </div>
      </div>
    </div>
  );
}
