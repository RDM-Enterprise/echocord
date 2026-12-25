import type { EchoCordBridge } from './index'

declare global {
  interface Window {
    echocord: EchoCordBridge
  }
}
