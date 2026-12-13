import Image from "next/image";
import logo from "../apple-icon.png";

export default function JobtrackBrand() {
  return (
    <span className="inline-flex items-center gap-2.5 font-bold">
      <Image src={logo} alt="" width={32} height={32} className="shrink-0 rounded-[9px]" />
      Jobtrack
    </span>
  );
}
