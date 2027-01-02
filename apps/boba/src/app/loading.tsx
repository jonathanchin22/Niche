/** Pages without their own stand-in are quick; an empty page beats a flash of something else. */
export default function Loading() {
  return <div role="status" aria-label="Loading" style={{ minHeight: "100svh" }} />
}
