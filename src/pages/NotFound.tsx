import { Link } from "react-router-dom";
import { Page } from "../components/Layout";

export function NotFound() {
  return (
    <Page>
      <div className="mx-auto max-w-md py-20 text-center">
        <h1 className="text-2xl font-semibold">Page not found</h1>
        <p className="mt-2 text-slate-500">This page isn't part of the proof of concept.</p>
        <Link to="/" className="btn-primary mt-6">
          Go home
        </Link>
      </div>
    </Page>
  );
}
