import { useState, type FormEvent } from 'react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { CheckCircle2 } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';

export function AboutPage() {
  const { storeSettings } = useStore();

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-14 space-y-12">
      <div className="border-b border-slate-200 pb-8">
        <p className="text-xs font-medium text-[#14365D] mb-2">About the Store</p>
        <h1 className="font-display text-3xl sm:text-4xl font-semibold text-slate-900 text-balance mb-4">
          Shop with Rajatraj Naik
        </h1>
        <p className="text-base text-slate-600 leading-relaxed">{storeSettings.tagline}</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="border border-slate-200 rounded-xl p-6 bg-[#F7F8FA]">
          <h2 className="font-display text-xl font-semibold text-slate-900 mb-2">
            01. Focused Curation
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Rather than overwhelming shoppers with thousands of anonymous listings, every object in our catalog is individually selected for material honesty—solid Moradabad brass, handloom khadi, vegetable-tanned leather, studio stoneware, and pure copper.
          </p>
        </div>

        <div className="border border-slate-200 rounded-xl p-6 bg-[#F7F8FA]">
          <h2 className="font-display text-xl font-semibold text-slate-900 mb-2">
            02. Transparent Indian Commerce
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            All prices are listed in Indian Rupees (₹) with free pan-India shipping. We accept prepaid UPI payments directly with zero extra fees or processing charges.
          </p>
        </div>
      </div>

      <div className="border border-slate-200 rounded-xl p-7 bg-white">
        <h2 className="font-display text-xl font-semibold text-slate-900 mb-4">
          Store Commitments
        </h2>
        <dl className="grid grid-cols-1 sm:grid-cols-3 gap-6 text-sm">
          <div>
            <dt className="text-xs text-slate-500 mb-1">Shipping Region</dt>
            <dd className="font-medium text-slate-900">India only ({storeSettings.deliveryEstimate})</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500 mb-1">Accepted Payments</dt>
            <dd className="font-medium text-slate-900">Prepaid UPI Only</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500 mb-1">Support</dt>
            <dd className="font-medium text-slate-900">{storeSettings.supportEmail}</dd>
          </div>
        </dl>
      </div>
    </div>
  );
}

export function ContactPage() {
  const { storeSettings } = useStore();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    const msgId = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    try {
      await setDoc(doc(db, 'contactMessages', msgId), {
        name: name.trim(),
        email: email.trim(),
        mobile: mobile.trim(),
        subject: subject.trim(),
        message: message.trim(),
        status: 'new',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setSubmitted(true);
      setName('');
      setEmail('');
      setMobile('');
      setSubject('');
      setMessage('');
    } catch (err) {
      if (err instanceof Error && err.message.includes('Missing or insufficient permissions')) {
        handleFirestoreError(err, OperationType.CREATE, `contactMessages/${msgId}`);
      }
      setError('Unable to send message right now. Please check all fields and try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-14">
      <div className="border-b border-slate-200 pb-6 mb-10">
        <p className="text-xs font-medium text-[#14365D] mb-1">Customer Care</p>
        <h1 className="font-display text-3xl sm:text-4xl font-semibold text-slate-900 mb-2">
          Contact Us
        </h1>
        <p className="text-sm text-slate-600">
          Have a question about an order, UPI confirmation, or product specifications? Send us a message directly.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
        <div className="md:col-span-5 bg-[#F7F8FA] border border-slate-200 rounded-xl p-6 space-y-4">
          <h2 className="font-display text-lg font-semibold text-slate-900">Support Channels</h2>
          <div className="text-sm space-y-3">
            <div>
              <span className="text-xs text-slate-500 block">Support Email</span>
              <span className="font-medium text-slate-900">{storeSettings.supportEmail}</span>
            </div>
            <div>
              <span className="text-xs text-slate-500 block">Support Phone</span>
              <span className="font-medium text-slate-900 tabular-nums">
                {storeSettings.supportPhone}
              </span>
            </div>
            <div>
              <span className="text-xs text-slate-500 block">Delivery Coverage</span>
              <span className="font-medium text-slate-900">India only ({storeSettings.deliveryEstimate})</span>
            </div>
          </div>
        </div>

        <div className="md:col-span-7 border border-slate-200 rounded-xl p-6 sm:p-7 bg-white">
          {submitted ? (
            <div className="py-8 text-center space-y-3">
              <CheckCircle2 className="w-8 h-8 text-[#14365D] mx-auto" />
              <h2 className="font-display text-xl font-semibold text-slate-900">
                Inquiry Received
              </h2>
              <p className="text-sm text-slate-600">
                Thank you for contacting Shop with Rajatraj Naik. Our team will respond shortly.
              </p>
              <button
                type="button"
                onClick={() => setSubmitted(false)}
                className="px-4 py-2 text-xs font-medium text-[#14365D] border border-slate-200 rounded-lg"
              >
                Send Another Inquiry
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">Name *</label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full border border-slate-200 rounded-lg px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#14365D]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">Email *</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full border border-slate-200 rounded-lg px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#14365D]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Mobile (Optional)
                  </label>
                  <input
                    type="tel"
                    maxLength={15}
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value)}
                    className="w-full border border-slate-200 rounded-lg px-3.5 py-2.5 text-sm tabular-nums focus:outline-none focus:border-[#14365D]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">Subject *</label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    className="w-full border border-slate-200 rounded-lg px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#14365D]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Message *</label>
                <textarea
                  rows={4}
                  required
                  minLength={5}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  className="w-full border border-slate-200 rounded-lg px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#14365D]"
                />
              </div>

              {error && <p className="text-xs text-red-600">{error}</p>}

              <button
                type="submit"
                disabled={submitting}
                className="px-6 py-3 text-sm font-medium text-white bg-[#14365D] hover:bg-[#0E2744] disabled:bg-slate-400 rounded-lg transition-colors"
              >
                {submitting ? 'Sending...' : 'Send Message'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

export function PrivacyPolicyPage() {
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-14 space-y-6 text-sm text-slate-600 leading-relaxed">
      <h1 className="font-display text-3xl font-semibold text-slate-900">Privacy Policy</h1>
      <p>
        Shop with Rajatraj Naik respects your privacy and collects only the details needed to fulfill orders within India (your name, Indian delivery address, 10-digit mobile number, and optional email for receipts).
      </p>
      <p>
        Guest order records are stored locally in your browser for immediate access and securely recorded in our order system strictly for fulfillment by the store administrator. We never sell or share customer phone numbers or addresses with third-party marketers.
      </p>
      <p>
        When you choose to optionally link a Google account inside My Account, your saved addresses and order history sync across your signed-in devices.
      </p>
    </div>
  );
}

export function TermsPage() {
  const { storeSettings } = useStore();
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-14 space-y-6 text-sm text-slate-600 leading-relaxed">
      <h1 className="font-display text-3xl font-semibold text-slate-900">Terms &amp; Conditions</h1>
      <p>
        By placing an order on Shop with Rajatraj Naik, you agree to the following store terms:
      </p>
      <ul className="list-disc pl-5 space-y-2">
        <li>All shipments are strictly limited to valid Indian PIN codes ({storeSettings.deliveryEstimate}).</li>
        <li>Only prepaid UPI payments are accepted. Orders begin in Payment Pending status and move to Processing only after admin confirmation of the UPI transfer.</li>
        <li>{storeSettings.returnPolicy}</li>
        <li>All prices are denominated in INR (₹) with zero extra fees, processing charges, or hidden surcharges.</li>
      </ul>
    </div>
  );
}

export function ShippingPolicyPage() {
  const { storeSettings } = useStore();
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-14 space-y-6 text-sm text-slate-600 leading-relaxed">
      <h1 className="font-display text-3xl font-semibold text-slate-900">
        Shipping &amp; Delivery Policy
      </h1>
      <p>
        We deliver exclusively within India across all 28 states and 8 Union Territories. Estimated transit time is {storeSettings.deliveryEstimate} after UPI payment verification.
      </p>
      <p>
        Shipping across India is completely free with no extra processing or handling fees added at checkout.
      </p>
      <p>
        Once dispatched, courier name and tracking details are attached to your order and accessible from My Orders and Track Order.
      </p>
    </div>
  );
}
