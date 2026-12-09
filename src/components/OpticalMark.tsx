/** Small, static line art: no image request or animation loop at the counter. */
export default function OpticalMark() {
  return <svg className="optical-mark" viewBox="0 0 160 92" fill="none" aria-hidden="true">
    <circle cx="46" cy="46" r="34" /><circle cx="114" cy="46" r="34" />
    <circle cx="46" cy="46" r="25" /><circle cx="114" cy="46" r="25" />
    <path d="M71 43c5-6 13-6 18 0M12 42 4 30m144 12 8-12M26 28l12-5m66 5 12-5" />
    <path className="optical-guide" d="M0 46h160M46 0v92m68-92v92" />
  </svg>;
}
