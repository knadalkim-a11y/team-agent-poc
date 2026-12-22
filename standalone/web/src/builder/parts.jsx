export const cx = (...a) => a.filter(Boolean).join(' ')
export const Pic = ({ icon: Icon, size = 16, ...rest }) => (
  <Icon size={size} strokeWidth={1.85} aria-hidden="true" {...rest} />
)
export function Btn({
  type = 'button',
  children,
  icon,
  kind = 'plain',
  size = 16,
  label,
  className,
  tip,
  ...rest
}) {
  return (
    <button
      type={type}
      className={cx(
        'b79',
        kind === 'outline' ? 'outline81' : kind,
        label && !children && 'icon79',
        className,
      )}
      aria-label={label}
      title={tip || (label && !children ? label : undefined)}
      {...rest}
    >
      {icon && <Pic icon={icon} size={size} />}
      {children}
    </button>
  )
}
