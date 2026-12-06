import { redirect } from "react-router";

export function loader() {
  return redirect("/week");
}

export default function Home() {
  return null;
}
