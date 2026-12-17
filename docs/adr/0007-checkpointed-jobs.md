# 0007. Jobs save progress; a sweep recovers lost ones

- Status: accepted
- Date: 2026-12-17

## Context

A photo submission runs through several steps: read the photos (a paid
call), plan, create a version, promote it, push. Any step can fail
part-way: a deploy, a Mongo or Redis blip, a lost job. Retrying from the
start paid for the read again and could create a second version. A lost job
left the person on "Reading the label" for ever.

## Decision

- **Checkpoints on the submission.** The vision read is saved as soon as it
  arrives (`extraction`). The pending version's id is assigned and saved
  before the version is created. A retry resumes from these checkpoints.
- **Fixed job ids** (`extract-<submission>`, `notify-<submission>-<event>`):
  queueing the same work twice does nothing.
- **Finishing only moves a submission out of `processing`.** A decision made
  meanwhile, by the sweep or an admin, stands.
- **A sweep every 10 minutes** (BullMQ job scheduler on the `maintenance`
  queue) re-queues submissions stuck in `processing` for 15 minutes with no
  job in flight. After 4 tries it marks them failed and sends the push.
- **Admins can replay dead extraction jobs** from scratch.

## Consequences

- A retry costs a database read, not another model call.
- A stuck submission resolves within about an hour, and the person hears
  about it.
- Each new step has to save its progress, or retries repeat it.
