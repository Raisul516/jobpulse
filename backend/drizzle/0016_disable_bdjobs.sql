-- bdjobs.com is no longer collected (its robots.txt closes the site to bots): switch off sources added earlier.
UPDATE "job_sources" SET "enabled" = false WHERE "adapter" = 'bdjobs';
