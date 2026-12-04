export const notify = (message, type = 'success') => {
  window.dispatchEvent(new CustomEvent('plotfarm-toast', { detail: { message, type } }))
}
