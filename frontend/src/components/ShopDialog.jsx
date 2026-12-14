import { useLayoutEffect, useRef } from "react";

export default function ShopDialog({ children, onClose, dismissOutside = false }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      className="modal-overlay"
      ref={ref}
      aria-labelledby="shop-dialog-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (dismissOutside && event.target === event.currentTarget) onClose();
      }}
    >
      {children}
    </dialog>
  );
}
