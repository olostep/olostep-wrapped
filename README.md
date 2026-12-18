# Olostep Wrapped

A year-end recap of a company's public progress, built so founders will post it.

The audience is founders of seed through Series D startups, mainly in New York and San Francisco. The recap reads as a light roast: a little sharp, still clearly on their side, and aimed at the progress they made over the year.

## Flow

A user enters the business domain. From that domain we look up the company, the founders, and what they shipped this year, then generate a wrapped they can post.

The post should read like something a founder would actually write: "hey, we've done this and this, our team has grown 10x, 30 new products." The numbers and the claims come from the public record for that company, not from a fixed template.

## What it pulls

Everything comes from the public web.

- Posts on X from the founders and their employees
- LinkedIn posts
- People and company search, to show how the team grew
- Changelog and website updates
- The company site in the web archive at the start of the year and at the end, as screenshots of how the site changed

The before-and-after site is the piece meant to travel. A founder can post the two screenshots and the rest of the recap without explaining the product.

## Scraping

[Olostep](https://olostep.com) is the scraping backend. Search, page scrapes, and people and company search all go through it, including archived copies of the company site.

## Local development

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

`npm run typecheck` generates Next.js route types and runs `tsc --noEmit`. The same check runs in GitHub Actions on pushes to `main` and on pull requests.
