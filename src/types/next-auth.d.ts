import "next-auth"

declare module "next-auth" {
  interface Session {
    user: {
      id: string
      email: string
      name: string | null
      image: string | null
      role: string
      permissions: string[]
      isActive: boolean
      isSuperAdmin: boolean
    }
  }

  interface User {
    role?: string
    permissions?: string[]
    isActive?: boolean
    isSuperAdmin?: boolean
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id: string
    role: string
  }
}
