// Booking route group layout.
// Imports the booking stylesheets straight from the repo's frontend/ folder
// (single source of truth) in the order expected by the booking runtime.
import "../../../frontend/styles/variables.css";
import "../../../frontend/styles/base.css";
import "../../../frontend/styles/layout.css";
import "../../../frontend/styles/components.css";
import "../../../frontend/styles/pages/booking.css";

export default function BookingLayout({ children }) {
  return <div className="se-booking-shell">{children}</div>;
}
