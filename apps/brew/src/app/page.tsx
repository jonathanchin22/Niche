import { getServerSession } from "@niche/auth/server"
import { getHomeFeed, getInviter, getProfile, getSuggestedPeople, isFollowing } from "@niche/database"
import AppShell from "@/components/ui/AppShell"
import { Community, CoverStory, Feed, Masthead } from "@/components/home/Cover"
import { Welcome } from "@/components/home/Welcome"
import { InvitedNote } from "@/components/invite/InvitedNote"
import { APP_ID, issueDate, issueNumber } from "@/lib/brew"

/**
 * The person behind ?invited_by= (set by /invite/accept), only while it's
 * true that the viewer follows them, so the note can't be faked into saying
 * otherwise.
 */
async function followedInviter(supabase: Awaited<ReturnType<typeof getServerSession>>["supabase"], userId: string, username?: string) {
  if (!username) return null
  try {
    const inviter = await getInviter(supabase, username)
    if (!inviter || inviter.id === userId) return null
    return await isFollowing(supabase, { follower_id: userId, following_id: inviter.id }) ? inviter : null
  } catch {
    return null
  }
}

export default async function HomePage({ searchParams }: { searchParams: { invited_by?: string } }) {
  const { supabase, user } = await getServerSession()
  if (!user) return null

  const [profile, feed, inviter] = await Promise.all([
    getProfile(supabase, user.id),
    getHomeFeed(supabase, { user_id: user.id, app_id: APP_ID }),
    followedInviter(supabase, user.id, searchParams.invited_by),
  ])
  const invitedNote = inviter && (
    <InvitedNote inviter={inviter} hasCups={[feed.cover, ...feed.entries].some(r => r?.user_id === inviter.id)} />
  )
  const issue = issueNumber(profile?.created_at)
  const date = issueDate()

  // The welcome page is for first opens only: no cups of your own and none
  // from anyone you follow. Everyone else gets the feed.
  if (!feed.cover) {
    const people = await getSuggestedPeople(supabase, { user_id: user.id, app_id: APP_ID, limit: 20 }).catch(() => [])
    return (
      <AppShell>
        <Welcome issue={issue} date={date} peopleHere={people.length} username={profile?.username} note={invitedNote} />
        <Community reviews={feed.community} viewerId={user.id} first />
      </AppShell>
    )
  }

  return (
    <AppShell>
      <Masthead issue={issue} date={date} />
      {invitedNote}
      <CoverStory review={feed.cover} when={feed.coverWhen} />
      <Feed reviews={feed.entries} />
      <Community reviews={feed.community.slice(0, feed.entries.length >= 12 ? 4 : 12)} viewerId={user.id} />
    </AppShell>
  )
}
