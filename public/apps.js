// Apps that offer their own official connection. Every address here was checked and belongs to the app itself. The agent reads this list too, so it can say what each one is good for.
const list = {
  'Popular': [
    ['GitHub', 'Code, issues and pull requests', 'https://api.githubcopilot.com/mcp/', 'github #24292f', ['Show my open issues as a checklist', 'What changed in my project this week?', 'Turn this note into an issue'], 'https://github.com/settings/personal-access-tokens'],
    ['Linear', 'Issues and projects', 'https://mcp.linear.app/mcp', 'linear #5e6ad2', ['What should I work on next?', 'Make an issue for everything I circled', 'Show this week’s issues as a board']],
    ['Notion', 'Pages and databases', 'https://mcp.notion.com/mcp', 'notion #191919', ['Build a page from my launch notes', 'Save this plan to Notion', 'Find what we wrote about pricing']],
    ['Figma', 'Designs and components', 'https://mcp.figma.com/mcp', 'figma #f24e1e', ['Build this Figma frame as a page', 'Use the colours from my design file', 'What fonts does this design use?']],
    ['Canva', 'Designs and templates', 'https://mcp.canva.com/mcp', 'canva #00b5bd', ['Make a poster for this page', 'Find my logo design', 'Turn this into a presentation']],
    ['Mobbin', 'Real app screens for inspiration', 'https://api.mobbin.com/mcp', 'M #111111', ['Show me five good sign-up screens', 'How do other apps do settings?', 'Find dark dashboards I could learn from']],
  ],
  'Looking things up': [
    ['Context7', 'Up to date guides for code', 'https://mcp.context7.com/mcp', 'C #0f9f6e', ['Use the newest way to do this', 'Is this library still up to date?']],
    ['Exa', 'Web search made for agents', 'https://mcp.exa.ai/mcp', 'E #1f40ed', ['Find ten small shops with great websites', 'What are people saying about this?']],
    ['DeepWiki', 'Explains any GitHub project', 'https://mcp.deepwiki.com/mcp', 'D #2f7de1', ['Explain how this project works', 'Where does it handle sign-in?']],
    ['Grep', 'Searches public code', 'https://mcp.grep.app', 'g #3a3a3a', ['How do others build this?', 'Find real examples of this effect']],
    ['Hugging Face', 'AI models and datasets', 'https://huggingface.co/mcp', 'huggingface #ffd21e', ['Find a small model that reads receipts', 'Which datasets have bird sounds?']],
    ['Cloudflare Docs', 'Cloudflare’s own guides', 'https://docs.mcp.cloudflare.com/mcp', 'cloudflare #f38020', ['How do I put this site online?', 'What does the free plan include?']],
  ],
  'Building and running': [
    ['Supabase', 'Databases and sign-in', 'https://mcp.supabase.com/mcp', 'supabase #1f9d63', ['Add accounts to my app', 'Show my newest sign-ups in a table']],
    ['Neon', 'Postgres databases', 'https://mcp.neon.tech/mcp', 'N #00a56b', ['Make a database for this app', 'Try this change on a copy first']],
    ['Vercel', 'Put sites online', 'https://mcp.vercel.com', 'vercel #111111', ['Is my site online?', 'Why did the last update fail?']],
    ['Netlify', 'Put sites online', 'https://mcp.netlify.com/mcp', 'netlify #0c9d92', ['Put this page online', 'Show my sites']],
    ['Sentry', 'Errors in your live app', 'https://mcp.sentry.dev/mcp', 'sentry #6a5fc1', ['What is breaking most often?', 'Fix the newest error']],
    ['PostHog', 'How people use your product', 'https://mcp.posthog.com/mcp', 'posthog #e5550c', ['Chart visitors for the last month', 'Where do people give up?']],
    ['Webflow', 'Websites and content', 'https://mcp.webflow.com/mcp', 'webflow #146ef5', ['Update the text on my home page', 'List my blog posts']],
  ],
  'Work and money': [
    ['Asana', 'Tasks and projects', 'https://mcp.asana.com/v2/mcp', 'asana #f06a6a', ['What is due this week?', 'Make tasks from this plan']],
    ['monday.com', 'Boards and tasks', 'https://mcp.monday.com/mcp', 'm #f0344f', ['Show my board as a table', 'Add these to my board']],
    ['Atlassian', 'Jira and Confluence', 'https://mcp.atlassian.com/v1/mcp', 'atlassian #0052cc', ['Show my Jira tickets', 'Find our page about onboarding']],
    ['Airtable', 'Tables and records', 'https://mcp.airtable.com/mcp', 'airtable #168fd0', ['Build a page from this table', 'Add these rows to my base']],
    ['Intercom', 'Customer conversations', 'https://mcp.intercom.com/mcp', 'intercom #1f6fed', ['What do people ask about most?', 'Write a help page from these questions']],
    ['Stripe', 'Payments and customers', 'https://mcp.stripe.com', 'stripe #635bff', ['Chart my sales for this month', 'Add a way to pay to this page']],
    ['PayPal', 'Payments and invoices', 'https://mcp.paypal.com/mcp', 'paypal #0070e0', ['Show unpaid invoices', 'Add a PayPal button to this page']],
  ],
}
export const groups = Object.keys(list)
export const catalog = groups.flatMap(group => list[group].map(([name, about, url, look, asks, key]) => ({ name, about, url, group, logo: look.split(' ')[0], tint: look.split(' ')[1], asks, key })))
const plain = t => String(t || '').toLowerCase().replace(/[^a-z0-9]/g, '')
/** The app in the list that a connection belongs to, by its address or by name. */
export const known = (name, url) => catalog.find(a => url && a.url.replace(/\/$/, '') === String(url).replace(/\/$/, '')) || catalog.find(a => plain(a.name) === plain(name) || plain(a.name).replace(/com$/, '') === plain(name)) || null
