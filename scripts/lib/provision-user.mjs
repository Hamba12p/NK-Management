const roles = new Set(['admin', 'manager', 'dpo', 'volunteer', 'volunteer_senior', 'volunteer_lead', 'intern', 'board_advisor'])

// This module is for trusted administrative scripts, never browser signup.
export function trustedAccountMetadata(role, presentation) {
  if (!roles.has(role)) throw new Error('Unsupported administrative role')
  const userMetadata = Object.fromEntries(Object.entries(presentation)
    .filter(([key]) => !['role', 'staffhub_role', 'app_metadata'].includes(key)))
  return { user_metadata: userMetadata, app_metadata: { staffhub_role: role } }
}

export async function provisionUser(supabase, usersByEmail, member, password) {
  const email = member.email.toLowerCase()
  const canonicalUser = usersByEmail.get(email)
  const legacyUser = member.legacyEmail ? usersByEmail.get(member.legacyEmail) : undefined
  if (canonicalUser && legacyUser && canonicalUser.id !== legacyUser.id) {
    throw new Error(`Cannot migrate ${member.legacyEmail}: ${email} is already assigned to a different account.`)
  }
  let user = canonicalUser || legacyUser
  const metadata = trustedAccountMetadata(member.role, {
    full_name: member.name, job_title: member.jobTitle, account_type: member.accountType,
    display_tag: member.tag, display_color: member.color,
  })
  if (user) {
    const update = { email, email_confirm: true, ...metadata }
    if (member.board) update.password = password
    const { data, error } = await supabase.auth.admin.updateUserById(user.id, update)
    if (error) throw error
    user = data.user
  } else {
    const { data, error } = await supabase.auth.admin.createUser({ email, password, email_confirm: true, ...metadata })
    if (error || !data.user) throw error ?? new Error(`Could not create ${email}`)
    user = data.user
  }
  const { error } = await supabase.from('profiles').upsert({
    id: user.id, full_name: member.name, email, role: member.role,
    job_title: member.jobTitle, account_type: member.accountType,
    display_tag: member.tag, display_color: member.color, updated_at: new Date().toISOString(),
  }, { onConflict: 'id' })
  if (error) throw error
  return user
}
