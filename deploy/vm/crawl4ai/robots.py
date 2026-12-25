# Gunicorn's own config file (docs.gunicorn.org/en/stable/configure.html), read as Crawl4AI's server starts: every page
# it reads is checked against the website's robots.txt first, with Crawl4AI's own server-wide default
# (docs.crawl4ai.com/core/browser-crawler-config, `set_defaults`).
from crawl4ai import CrawlerRunConfig

CrawlerRunConfig.set_defaults(check_robots_txt=True)
