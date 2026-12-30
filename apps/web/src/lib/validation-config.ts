import { z } from 'zod'

// This module runs before shared schemas are constructed. Avoid probing for
// dynamic code generation on pages served under the strict script policy.
z.config({ jitless: true })
