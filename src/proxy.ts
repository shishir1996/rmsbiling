import { auth } from "@/lib/auth"
import { NextResponse } from "next/server"

export default auth((req) => {
  const { nextUrl, auth: session } = req
  const isLoggedIn = !!session
  const isActive = !session?.user || session.user.isActive !== false
  const isAuthPage = nextUrl.pathname.startsWith("/login")
  const isApiAuth = nextUrl.pathname.startsWith("/api/auth")
  const isPublic = isAuthPage || isApiAuth || nextUrl.pathname === "/_not-found"

  if (isPublic) {
    if (isAuthPage && isLoggedIn && isActive)
      return NextResponse.redirect(new URL("/", nextUrl))
    return NextResponse.next()
  }

  if (!isLoggedIn) {
    const loginUrl = new URL("/login", nextUrl)
    loginUrl.searchParams.set("callbackUrl", nextUrl.pathname)
    return NextResponse.redirect(loginUrl)
  }

  if (!isActive) {
    const loginUrl = new URL("/login", nextUrl)
    loginUrl.searchParams.set("disabled", "1")
    return NextResponse.redirect(loginUrl)
  }

  return NextResponse.next()
})

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|public/).*)"],
}
