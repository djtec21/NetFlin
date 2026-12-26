export default function Logo() {
  return (
    <>
      <svg viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="nf" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ff5a45"/><stop offset="1" stopColor="#a80f1c"/></linearGradient></defs><rect width="64" height="64" rx="16" fill="url(#nf)"/><path d="M20 16c0-3 2.5-4.200 5-3 12 5 22 11 27 16 2.200 2.200 2 4.200-.5 5.800L26 51c-3 1.800-6 .2-6-3z" fill="#fff"/><path d="M17 45c10-1 19-7 23-19-1 13-7 22-20 27z" fill="url(#nf)"/></svg>
      <span className="wordmark">net<em>flin</em></span>
    </>
  );
}
