/** Round player badge for duel scoreboards: the profile photo, or the first letter for guests. */
export default function SideAvatar({ url, name, className }) {
  if (url) return <img src={url} alt="" className={`${className} object-cover`} />;
  return <span className={className}>{(String(name ?? "")[0] ?? "?").toUpperCase()}</span>;
}
