"use client"

import { Component, type ReactNode } from "react"

/** Catches a failure of the live map (the library, WebGL or its chunk), so the page keeps its plate and says so. */
export class MapBoundary extends Component<
  { children: ReactNode; onFail: () => void },
  { failed: boolean }
> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch() {
    this.props.onFail()
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}
