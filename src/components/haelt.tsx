"use client";

import Link from "next/link";
import { Component, type ErrorInfo, type ReactNode } from "react";

/**
 * Klemmt ein Teil der Wohnung, zum Beispiel die Liste unten, läuft der Rest weiter:
 * Statt des Teils steht hier, wo der Tag trotzdem zu finden ist.
 */
export class Holds extends Component<{ children: ReactNode; /** Was fehlt, im Satz „… klemmt gerade“. */ what: string }, { broken: boolean }> {
  state = { broken: false };

  static getDerivedStateFromError() {
    return { broken: true };
  }

  componentDidCatch(error: Error, { componentStack }: ErrorInfo) {
    console.error("wohnung:", this.props.what, error, componentStack);
  }

  render() {
    if (!this.state.broken) return this.props.children;
    return (
      <p className="wohnung-klemmt" role="status">
        {this.props.what} klemmt gerade.{" "}
        <button type="button" onClick={() => this.setState({ broken: false })}>Nochmal versuchen</button>
        <Link href="/liste">Als Liste ansehen</Link>
      </p>
    );
  }
}
