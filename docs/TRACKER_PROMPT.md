Export the posts as one JSON file for BuildrPost. Return only valid JSON in this shape:

{
  "tracker": "Name of this research tracker",
  "posts": [
    {
      "text": "The complete post, with line breaks as \n",
      "pillar": "Remote Work",
      "category": "Job Search",
      "style": "Practical Advice",
      "tags": ["remote jobs", "applications"],
      "origin": "generated",
      "source": "@handle, publication or URL the idea came from",
      "verification_required": false
    }
  ]
}

Rules:
- "text" is required and must be the full post, ready to publish. Never shorten it.
- "origin" is "original" for a post you found and "generated" for a post you wrote.
- "pillar" should be one of: Remote Work, Making Money Online, Entrepreneurship, Geo Arbitrage, Philippines Living, Digital Business, Building in Public, Hiring and Outsourcing, Sales and Marketing, Mindset and Reality.
- "style" should be one of: Data Nuggets, Contrarian Takes, Personal Experiences, Educational, Short Observations, Questions, Controversial Opinions, Storytelling, Statistics, Industry Insights, Engagement Hooks, Hot Takes, Practical Advice, Promotional.
- "category" is a short topic of two or three words. Reuse the same names across exports.
- Set "verification_required" to true for any post with a statistic, price, law, visa rule or claim that has to be checked.
- Leave out anything you do not know. Do not invent a source.
