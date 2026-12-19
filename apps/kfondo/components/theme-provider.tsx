'use client'

import * as React from 'react'
import {
  ThemeProvider as NextThemesProvider,
  type ThemeProviderProps,
} from 'next-themes'

// next-themes는 깜빡임을 막는 <script>를 그리는데, React 19는 클라이언트에서 실행되는 script를 그리면 경고한다.
// 서버 HTML에는 실행되는 script를 그대로 두고, 클라이언트에서는 실행되지 않는 형식으로 바꿔 경고를 없앤다.
// (그 script에는 suppressHydrationWarning이 붙어 있어 type 차이는 hydration 오류가 되지 않는다)
const clientScriptProps =
  typeof window === 'undefined' ? undefined : ({ type: 'application/json' } as const)

export function ThemeProvider({ children, ...props }: ThemeProviderProps) {
  return (
    <NextThemesProvider scriptProps={clientScriptProps} {...props}>
      {children}
    </NextThemesProvider>
  )
}
