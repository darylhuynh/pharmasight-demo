import { Link } from "react-router-dom";
import { Main } from "../components/Shell";

export function NotFound() {
  return (
    <Main narrow>
      <div className="py-20 text-center">
        <h1 className="text-xl font-semibold">Page not found</h1>
        <p className="mt-1 text-sm text-slate-500">This page doesn't exist or was moved.</p>
        <Link to="/" className="btn-primary mt-5">
          Go home
        </Link>
      </div>
    </Main>
  );
}
