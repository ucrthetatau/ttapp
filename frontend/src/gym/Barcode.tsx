import JsBarcode from "jsbarcode";
import { useEffect, useRef } from "react";

// Draws `value` as a Code128 barcode. White background always, even in dark mode -- a barcode
// scanner at the gym door needs real contrast, not whatever the phone's theme happens to be.
export default function Barcode({ value }: { value: string }) {
  const svg = useRef<SVGSVGElement>(null);

  useEffect(() => {
    if (!svg.current) return;
    JsBarcode(svg.current, value, {
      format: "CODE128",
      displayValue: false,
      margin: 0,
      height: 170,
      background: "#ffffff",
      lineColor: "#000000",
    });
  }, [value]);

  return (
    <div className="w-full rounded-2xl bg-white p-3">
      <svg ref={svg} className="w-full" />
    </div>
  );
}
