-- PlanForge seed data (demo only). Passwords documented in README.
PRAGMA foreign_keys = ON;

INSERT OR IGNORE INTO users (id,name,email,password_hash,role,job_title) VALUES
(1,'Platform Admin','admin@planforge.demo','pbkdf2$100000$a4DGKKa76tCzZrDfRanznA==$wy3BMgjrTWDf7xRedqMfAZ33JegvEHOJxT/t7o5tztM=','admin','Workspace Administrator'),
(2,'Demo Lead','demo@planforge.demo','pbkdf2$100000$uy5cfBqU0TcxnGcDplmFDQ==$TVvmiDbfqC0FsDoD7BJsHrm5MM0AkGhE63DYUK3bjtU=','user','Product Lead'),
(3,'Sara Khan','sara@planforge.demo','pbkdf2$100000$jRD/MZhWKQPUYORnshgB3Q==$yVHqbSMPz+VpN/tdVQIOy/rX8z5dMbuDeSQRREoIShY=','user','UX Designer'),
(4,'Bilal Ahmed','bilal@planforge.demo','pbkdf2$100000$0bX2w7jwjKfV7eXYhCh4EQ==$gMjmmgNQO1pGFvR9f1eiVUK1LoSOcYDeDFutD6/9Iek=','user','Frontend Developer'),
(5,'Ayesha Noor','ayesha@planforge.demo','pbkdf2$100000$hwYaOBvw+wHG3i7URNPwJw==$8hRud5pr21nbyWWxcrippvPY80Qey7kk7FznQ3Hn5QI=','user','Project Manager'),
(6,'Omar Farooq','omar@planforge.demo','pbkdf2$100000$wluCa0bYSFtv45cLvhYA3A==$nd472zy1wCG5rMpKg5/VQ+1nJqrPivKBBsTUQObXjzM=','user','Backend Developer'),
(7,'Zain Malik','zain@planforge.demo','pbkdf2$100000$27bEh1yDJNQPErxl8TeAdw==$Y1Urv7P6CPG2KiuB6QaWkjcV66f65W+dPor7nC8vuv4=','user','QA Engineer');

INSERT OR IGNORE INTO projects (id,name,description,status,color,owner_id,start_date,due_date) VALUES
(1,'Website Relaunch','Redesign and rebuild the public marketing website with a new design system, faster pages and measurable conversion goals.','active','indigo',2,date('now','-21 days'),date('now','+24 days')),
(2,'Mobile App Launch','Ship the first public release of the companion mobile app: onboarding, core flows, store listings and launch checklist.','active','violet',2,date('now','-14 days'),date('now','+38 days')),
(3,'Q1 Marketing Campaign','Plan and run the Q1 acquisition campaign across content, social and email with weekly performance reviews.','planning','fuchsia',3,date('now','-3 days'),date('now','+52 days')),
(4,'Internal CRM Migration','Migrate sales data from spreadsheets into the new CRM, clean duplicates and train the team on the new pipeline.','on_hold','sky',1,date('now','-30 days'),date('now','+16 days')),
(5,'Customer Onboarding Revamp','Shorten time-to-value for new customers with a guided checklist, in-app tips and a redesigned welcome email series.','active','emerald',5,date('now','-10 days'),date('now','+20 days'));

INSERT OR IGNORE INTO project_members (project_id,user_id,role) VALUES
(1,2,'owner'),(1,3,'admin'),(1,4,'member'),(1,6,'member'),(1,7,'viewer'),
(2,2,'owner'),(2,4,'admin'),(2,5,'member'),(2,7,'member'),
(3,3,'owner'),(3,2,'member'),(3,5,'admin'),(3,7,'viewer'),
(4,1,'owner'),(4,2,'admin'),(4,6,'member'),(4,5,'member'),
(5,5,'owner'),(5,2,'member'),(5,3,'member'),(5,6,'viewer');

INSERT OR IGNORE INTO tasks (id,project_id,title,description,status,priority,assignee_id,created_by,due_date,position,completed_at) VALUES
(1,1,'Audit current website analytics','Review traffic, bounce and conversion funnels to baseline the relaunch.','done','high',2,2,date('now','-12 days'),1,datetime('now','-11 days')),
(2,1,'Design new homepage wireframes','Low-fi wireframes for hero, features, pricing and proof sections.','done','high',3,2,date('now','-6 days'),2,datetime('now','-5 days')),
(3,1,'Build design system tokens','Colour, type, spacing and component tokens shared by web and app.','in_progress','urgent',3,2,date('now','+2 days'),1,NULL),
(4,1,'Implement landing page sections','Build hero, feature grid and pricing sections from approved designs.','in_progress','high',4,2,date('now','+5 days'),2,NULL),
(5,1,'Write SEO metadata for key pages','Titles, descriptions and Open Graph tags for the top 12 pages.','todo','medium',2,3,date('now','+9 days'),1,NULL),
(6,1,'Set up contact form API','Validated contact endpoint with spam protection and inbox notifications.','review','medium',6,2,date('now','+1 days'),1,NULL),
(7,1,'Accessibility pass (WCAG AA)','Keyboard, contrast and screen-reader checks on all new templates.','todo','high',7,2,date('now','+12 days'),2,NULL),
(8,1,'Performance budget and image pipeline','Compress hero media and enforce a 200KB JS budget in CI.','todo','low',4,4,date('now','+15 days'),3,NULL),
(9,2,'Finalise onboarding flow','Three-step onboarding with progress indicator and skip option.','in_progress','urgent',4,2,date('now','+3 days'),1,NULL),
(10,2,'Push notification permissions','Ask at the right moment with a clear value explanation screen.','todo','medium',4,2,date('now','+8 days'),1,NULL),
(11,2,'App store screenshots and copy','Prepare listing assets for both stores in two sizes.','review','high',5,2,date('now','+4 days'),1,NULL),
(12,2,'Beta feedback triage','Group beta tester feedback into must-fix vs nice-to-have.','done','high',2,2,date('now','-2 days'),1,datetime('now','-1 days')),
(13,2,'Crash reporting integration','Wire crash reporting and alert the on-call channel.','todo','high',7,4,date('now','+10 days'),2,NULL),
(14,2,'Release checklist and rollback plan','Document store submission steps and a rollback procedure.','todo','medium',5,2,date('now','+18 days'),3,NULL),
(15,3,'Define campaign audience segments','Three segments with messaging angles and channel mix.','done','medium',3,3,date('now','-1 days'),1,datetime('now','-1 days')),
(16,3,'Draft content calendar','Four weeks of posts, articles and email sends.','in_progress','high',3,3,date('now','+6 days'),1,NULL),
(17,3,'Landing page for campaign offer','Dedicated page with lead magnet download.','todo','high',2,3,date('now','+11 days'),1,NULL),
(18,3,'Set up UTM tracking template','Shared naming convention and dashboard links.','todo','low',5,5,date('now','+7 days'),2,NULL),
(19,4,'Export and clean spreadsheet data','Dedupe contacts and normalise company names before import.','done','high',6,1,date('now','-8 days'),1,datetime('now','-7 days')),
(20,4,'Map pipeline stages','Agree stage definitions with sales leads.','in_progress','medium',2,1,date('now','+4 days'),1,NULL),
(21,4,'Train sales team on new CRM','Two 45-minute sessions plus a quick-reference guide.','todo','medium',5,1,date('now','+14 days'),1,NULL),
(22,5,'Map current onboarding drop-off','Funnel analysis of signup to first project created.','done','high',5,5,date('now','-4 days'),1,datetime('now','-3 days')),
(23,5,'Design guided checklist UI','Checklist card with progress ring on the dashboard.','in_progress','urgent',3,5,date('now','+2 days'),1,NULL),
(24,5,'Rewrite welcome email series','Five emails focused on one action each.','review','medium',2,5,date('now','+3 days'),1,NULL),
(25,5,'Add sample project template','Pre-filled demo project so new users see value instantly.','todo','high',6,5,date('now','+9 days'),1,NULL),
(26,5,'Measure activation after launch','Compare 7-day activation before and after the revamp.','todo','low',5,5,date('now','+20 days'),2,NULL);

INSERT OR IGNORE INTO task_comments (task_id,user_id,body) VALUES
(3,4,'Tokens are drafted in the shared file — reviewing naming with Sara today.'),
(3,3,'Renamed the surface scale to match the app. Ready for a second look.'),
(6,2,'Form validation looks good. Please add rate limiting before merge.'),
(23,5,'Checklist copy is final; waiting on the progress ring component.');

INSERT OR IGNORE INTO notifications (user_id,type,title,body,link,is_read) VALUES
(2,'task_assigned','New task assigned to you','“Write SEO metadata for key pages” in Website Relaunch is due soon.','/projects/1',0),
(2,'task_review','Task ready for review','“Set up contact form API” moved to Review in Website Relaunch.','/projects/1',0),
(2,'team','You were added to a project','Ayesha Noor added you to Customer Onboarding Revamp as Member.','/projects/5',1),
(1,'project','CRM migration is on hold','Internal CRM Migration was marked On hold pending data sign-off.','/projects/4',0),
(3,'task_assigned','New task assigned to you','“Build design system tokens” is marked Urgent in Website Relaunch.','/projects/1',0),
(5,'task_review','Task ready for review','“Rewrite welcome email series” moved to Review.','/projects/5',0);

INSERT OR IGNORE INTO activity_log (user_id,project_id,action,entity,entity_id,detail,created_at) VALUES
(2,1,'project.create','project',1,'Demo Lead created project “Website Relaunch”',datetime('now','-21 days')),
(3,1,'task.status','task',2,'Sara Khan moved “Design new homepage wireframes” to Done',datetime('now','-5 days')),
(4,1,'task.status','task',4,'Bilal Ahmed moved “Implement landing page sections” to In progress',datetime('now','-2 days')),
(6,1,'task.status','task',6,'Omar Farooq moved “Set up contact form API” to Review',datetime('now','-1 days')),
(2,2,'task.status','task',12,'Demo Lead moved “Beta feedback triage” to Done',datetime('now','-1 days')),
(5,5,'project.create','project',5,'Ayesha Noor created project “Customer Onboarding Revamp”',datetime('now','-10 days')),
(3,3,'task.create','task',16,'Sara Khan created task “Draft content calendar”',datetime('now','-2 days')),
(1,4,'project.update','project',4,'Platform Admin marked “Internal CRM Migration” as On hold',datetime('now','-3 days'));
