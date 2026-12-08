import { supabase } from '@/lib/supabase'

export interface Tag {
  slug: string;
  name: string;
  description: string;
  color: string;
  icon?: string;
}

export const tags: Record<string, Tag> = {
  'free': {
    slug: 'free',
    name: 'Free',
    description: 'Tools with free plans or free trials available',
    color: 'bg-green-600',
    icon: '🆓'
  },
  'paid': {
    slug: 'paid',
    name: 'Paid',
    description: 'Premium tools with paid plans',
    color: 'bg-purple-600',
    icon: '💎'
  },
  'beginner-friendly': {
    slug: 'beginner-friendly',
    name: 'Beginner Friendly',
    description: 'Easy to use tools perfect for beginners',
    color: 'bg-blue-600',
    icon: '👋'
  },
  'content-creation': {
    slug: 'content-creation',
    name: 'Content Creation',
    description: 'Tools for writing, editing, and creating content',
    color: 'bg-indigo-600',
    icon: '✍️'
  },
  'seo': {
    slug: 'seo',
    name: 'SEO',
    description: 'Tools optimized for search engine optimization',
    color: 'bg-cyan-600',
    icon: '🔍'
  },
  'marketing': {
    slug: 'marketing',
    name: 'Marketing',
    description: 'Tools for marketing campaigns and automation',
    color: 'bg-pink-600',
    icon: '📢'
  },
  'design': {
    slug: 'design',
    name: 'Design',
    description: 'Visual design and image generation tools',
    color: 'bg-orange-600',
    icon: '🎨'
  },
  'automation': {
    slug: 'automation',
    name: 'Automation',
    description: 'Workflow automation and productivity tools',
    color: 'bg-yellow-600',
    icon: '⚡'
  },
  'team-collaboration': {
    slug: 'team-collaboration',
    name: 'Team Collaboration',
    description: 'Tools for team communication and collaboration',
    color: 'bg-teal-600',
    icon: '👥'
  },
  'enterprise': {
    slug: 'enterprise',
    name: 'Enterprise',
    description: 'Enterprise-grade tools with advanced features',
    color: 'bg-slate-600',
    icon: '🏢'
  }
};

export function getTagBySlug(slug: string): Tag | undefined {
  return tags[slug];
}

// The database is the real list of tags: a tool can carry any tag slug, and a
// hardcoded map silently drifts, which is how /tag/freemium and three others
// came to 404 while their rows sat in the database. Resolve from the database
// first and fall back to the map only for presentation details.
export async function getTagFromDb(slug: string): Promise<Tag | null> {
  const { data, error } = await supabase
    .from('tags')
    .select('slug, name, description, icon')
    .eq('slug', slug)
    .maybeSingle()

  if (error || !data) return null

  const fallback = tags[slug]
  const name = data.name || fallback?.name || data.slug

  return {
    slug: data.slug,
    name,
    description:
      data.description || fallback?.description || `AI tools tagged ${name}`,
    color: fallback?.color || 'bg-slate-600',
    icon: data.icon || fallback?.icon,
  }
}

export function getAllTags(): Tag[] {
  return Object.values(tags);
}

export function getTagsBySlugs(slugs: string[]): Tag[] {
  return slugs.map(slug => tags[slug]).filter(Boolean);
}
