import { Component, OnInit, inject } from '@angular/core';
import { CommonModule, DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from './api.service';

@Component({
  standalone: true, selector: 'ss-page', imports: [CommonModule, FormsModule, DatePipe, DecimalPipe],
  template: `
  <header class="topbar">
    <a class="brand" (click)="go('home')">✦ Scholar<span>Sphere</span></a>
    <nav>
      <a (click)="go('scholarships')">Explore</a>
      @if (api.user()) {
        @if (api.user()?.role === 'student') {
          <a (click)="go('dashboard')">Dashboard</a><a (click)="go('applications')">Applications</a>
          <a (click)="go('saved')">Saved</a>
        }
        @if (api.user()?.role === 'admin') {
          <a (click)="go('admin')">Scholarships</a><a (click)="go('review')">Review applications</a><a (click)="go('users')">Users</a>
        }
        <a (click)="go('notifications')">Notifications <small class="count" *ngIf="unread">{{unread}}</small></a>
        <a (click)="go('profile')">Profile</a><button class="navbtn" (click)="logout()">Sign out</button>
      } @else { <a (click)="go('login')">Sign in</a><a class="navcta" (click)="go('register')">Get started</a> }
    </nav>
  </header>
  <main>
    @if (view==='home') {
      <section class="hero">
        <div><small class="eyebrow">YOUR NEXT CHAPTER STARTS HERE</small><h1>Make your ambition<br><em>affordable.</em></h1>
        <p>Discover scholarships that match your goals. Apply with confidence. Keep every opportunity in view.</p>
        <button class="primary" (click)="go('scholarships')">Explore scholarships ↗</button>
        @if (!api.user()) { <button class="secondary" (click)="go('register')">Create free account</button> }</div>
        <div class="hero-art"><div class="award"><small>✦ OPPORTUNITY AWAITS</small><h2>Scholarships</h2><p>Find funding for your next chapter.</p><b>Discover · Apply · Track</b></div></div>
      </section>
      <section class="features"><article><b>01</b><h3>Find your fit</h3><p>Search opportunities by category, amount and deadline.</p></article><article><b>02</b><h3>Apply simply</h3><p>Submit supporting documents in one place.</p></article><article><b>03</b><h3>Track progress</h3><p>Follow application status and review updates.</p></article></section>
      <section class="content"><div class="section-head"><div><small class="eyebrow">START EXPLORING</small><h2>Opportunities worth a look</h2></div><button class="secondary" (click)="go('scholarships')">View all →</button></div>
      <div class="grid">@for(s of featured; track s._id){<article class="card"><small>{{s.category}} · {{s.status}}</small><h3>{{s.title}}</h3><p>{{s.provider}}</p><h2>₹{{s.amount|number}}</h2><p>{{s.description}}</p><button class="secondary" (click)="openScholarship(s)">View details</button></article>}</div></section>
    } @else if (view==='login' || view==='register') {
      <section class="auth card"><small class="eyebrow">WELCOME TO SCHOLARSPHERE</small><h1>{{view==='login'?'Welcome back':'Create your account'}}</h1><p>{{view==='login'?'Sign in to continue your journey.':'Join and discover opportunities.'}}</p>
        <form (ngSubmit)="authSubmit()">
          @if(view==='register'){<label>Full name<input name="name" [(ngModel)]="auth.name" required minlength="2"></label>}
          <label>Email address<input name="email" type="email" [(ngModel)]="auth.email" required></label>
          <label>Password<input name="password" type="password" [(ngModel)]="auth.password" required minlength="6"></label>
          <button class="primary" [disabled]="busy">{{busy?'Please wait…':view==='login'?'Sign in':'Create student account'}}</button>
        </form><p class="notice">{{message}}</p><a (click)="go(view==='login'?'register':'login')">{{view==='login'?'Create an account':'Already registered? Sign in'}}</a>
      </section>
    } @else if (view==='scholarships') {
      <section class="content"><small class="eyebrow">THE OPPORTUNITY BOARD</small><h1>Find your <em>scholarship.</em></h1>
        <div class="filters"><input placeholder="Search title or provider…" [(ngModel)]="search" (keyup.enter)="loadScholarships()">
          <select [(ngModel)]="category"><option value="">All categories</option><option value="merit">Merit</option><option value="need-based">Need-based</option><option value="sports">Sports</option><option value="minority">Minority</option><option value="research">Research</option><option value="other">Other</option></select>
          <select [(ngModel)]="sort"><option value="deadline-asc">Deadline: soonest</option><option value="amount-desc">Amount: high to low</option><option value="amount-asc">Amount: low to high</option><option value="newest">Newest</option></select>
          <button class="primary" (click)="loadScholarships()">Search</button></div>
        <p class="notice">{{message}}</p><div class="grid">@for(s of items;track s._id){<article class="card"><div class="card-top"><small>{{s.category}} · {{s.status}}</small><button class="iconbtn" (click)="toggleSave(s)" [disabled]="!api.user()" title="Save scholarship">♡</button></div><h3>{{s.title}}</h3><p>{{s.provider}}</p><h2>₹{{s.amount|number}}</h2><p>{{s.description}}</p><small>Deadline: {{s.applicationDeadline|date}}</small><button class="secondary" (click)="openScholarship(s)">View details →</button></article>} @empty {<p>No scholarships found. Try another search.</p>}</div>
      </section>
    } @else if (view==='detail' && selected) {
      <section class="content detail"><small class="eyebrow">OPPORTUNITY DETAILS</small><h1>{{selected.title}}</h1><h2>₹{{selected.amount|number}}</h2><p>{{selected.provider}} · {{selected.category}}</p><p>{{selected.description}}</p><p><b>Application deadline:</b> {{selected.applicationDeadline|date}}</p>
        <div class="card"><h3>Eligibility</h3><p>Qualification: {{selected.eligibility?.minQualification || 'As specified by provider'}}</p><p>Minimum percentage: {{selected.eligibility?.minPercentage || 0}}%</p><p>Maximum family income: {{selected.eligibility?.maxFamilyIncome ? ('₹'+(selected.eligibility.maxFamilyIncome|number)) : 'No stated limit'}}</p><p>Course: {{selected.eligibility?.courseRestriction || 'Any'}}</p><h3>Documents required</h3><ul>@for(d of selected.documentsRequired || [];track d){<li>{{d}}</li>}</ul></div>
        <button class="primary" (click)="startApply()">Apply for this scholarship</button><button class="secondary" (click)="toggleSave(selected)">Save for later</button>
      </section>
    } @else if (view==='apply' && selected) {
      <section class="content"><small class="eyebrow">APPLICATION FORM</small><h1>Apply: {{selected.title}}</h1><p>Attach the documents requested by the scholarship provider. You can upload up to 10 files.</p>
        <form class="card formgrid" (ngSubmit)="submitApplication()"><label class="wide">Additional notes<textarea name="notes" rows="4" maxlength="2000" [(ngModel)]="notes" placeholder="Share any additional eligibility information (optional)"></textarea></label>
          <label class="wide">Supporting documents<input type="file" multiple (change)="onFiles($event)" accept=".pdf,.png,.jpg,.jpeg,.doc,.docx"></label>
          <p class="wide muted">{{files.length}} file(s) selected. Maximum 10 files.</p>
          <button class="primary" [disabled]="busy || files.length>10">{{busy?'Submitting…':'Submit application'}}</button><p class="notice wide">{{message}}</p></form>
      </section>
    } @else if (view==='dashboard' || view==='applications') {
      <section class="content"><small class="eyebrow">YOUR SCHOLARSHIP SPACE</small><h1>{{view==='dashboard'?'Your dashboard':'My applications'}}</h1>
        <div class="stats"><div class="stat"><b>{{applications.length}}</b><span>Total applications</span></div><div class="stat"><b>{{countStatus('pending')}}</b><span>Pending</span></div><div class="stat"><b>{{countStatus('approved')}}</b><span>Approved</span></div></div>
        <div class="grid">@for(a of applications;track a._id){<article class="card"><small>{{a.status}}</small><h3>{{a.scholarship?.title || 'Scholarship application'}}</h3><p>{{a.scholarship?.provider}}</p><p>Submitted: {{a.createdAt|date}}</p>@if(a.reviewNotes){<p><b>Review note:</b> {{a.reviewNotes}}</p>}<button class="secondary" (click)="withdraw(a)" *ngIf="a.status==='pending'">Withdraw application</button></article>} @empty {<p>No applications yet. Explore scholarships to get started.</p>}</div><button class="primary" (click)="go('scholarships')">Explore scholarships</button>
      </section>
    } @else if (view==='saved') {
      <section class="content"><small class="eyebrow">BOOKMARKS</small><h1>Saved scholarships</h1><div class="grid">@for(s of saved;track s._id){<article class="card"><h3>{{s.title}}</h3><p>{{s.provider}}</p><h2>₹{{s.amount|number}}</h2><button class="secondary" (click)="openScholarship(s)">View</button><button class="textbtn" (click)="toggleSave(s)">Remove saved</button></article>} @empty {<p>You haven't saved any scholarships yet.</p>}</div></section>
    } @else if (view==='notifications') {
      <section class="content"><div class="section-head"><div><small class="eyebrow">UPDATES</small><h1>Notifications</h1></div><button class="secondary" (click)="markAllRead()">Mark all as read</button></div>
        <div class="stack">@for(n of notifications;track n._id){<article class="card"><div class="card-top"><b>{{n.title || n.type || 'Update'}}</b><small>{{n.createdAt|date:'medium'}}</small></div><p>{{n.message}}</p><span class="status">{{n.isRead?'Read':'Unread'}}</span>@if(!n.isRead){<button class="textbtn" (click)="markRead(n)">Mark read</button>}<button class="textbtn" (click)="deleteNotification(n)">Delete</button></article>} @empty {<p>No notifications yet.</p>}</div>
      </section>
    } @else if (view==='admin') {
      <section class="content"><small class="eyebrow">ADMIN WORKSPACE</small><h1>Scholarship management</h1><form class="card formgrid" (ngSubmit)="createScholarship()">
        <label>Title<input name="title" [(ngModel)]="scholar.title" required></label><label>Provider<input name="provider" [(ngModel)]="scholar.provider" required></label>
        <label>Amount (₹)<input type="number" min="0" name="amount" [(ngModel)]="scholar.amount" required></label><label>Total slots<input type="number" min="1" name="totalSlots" [(ngModel)]="scholar.totalSlots" required></label>
        <label>Category<select name="category" [(ngModel)]="scholar.category"><option value="merit">Merit</option><option value="need-based">Need-based</option><option value="sports">Sports</option><option value="minority">Minority</option><option value="research">Research</option><option value="other">Other</option></select></label>
        <label>Status<select name="status" [(ngModel)]="scholar.status"><option value="draft">Draft</option><option value="active">Active</option><option value="closed">Closed</option></select></label>
        <label class="wide">Description<textarea name="description" [(ngModel)]="scholar.description" required rows="4"></textarea></label>
        <label>Start date<input type="date" name="applicationStartDate" [(ngModel)]="scholar.applicationStartDate" required></label><label>Deadline<input type="date" name="applicationDeadline" [(ngModel)]="scholar.applicationDeadline" required></label>
        <label class="wide">Required documents (comma-separated)<input name="documentsRequired" [(ngModel)]="documentsRequired"></label>
        <button class="primary">Create scholarship</button><p class="notice">{{message}}</p>
      </form><h2>Existing scholarships</h2><div class="stack">@for(s of adminScholarships;track s._id){<article class="card"><div class="card-top"><b>{{s.title}}</b><span class="status">{{s.status}}</span></div><p>{{s.provider}} · ₹{{s.amount|number}}</p><div class="actions"><button class="secondary" (click)="changeScholarshipStatus(s,'active')">Activate</button><button class="secondary" (click)="changeScholarshipStatus(s,'closed')">Close</button><button class="textbtn" (click)="deleteScholarship(s)">Delete</button></div></article>}</div></section>
    } @else if (view==='review') {
      <section class="content"><small class="eyebrow">ADMIN WORKSPACE</small><h1>Review applications</h1><div class="filters"><select [(ngModel)]="reviewFilter" (change)="loadAdminApplications()"><option value="">All statuses</option><option value="pending">Pending</option><option value="under-review">Under review</option><option value="approved">Approved</option><option value="rejected">Rejected</option></select><button class="secondary" (click)="loadAdminApplications()">Refresh</button></div>
        <div class="stack">@for(a of adminApplications;track a._id){<article class="card"><div class="card-top"><b>{{a.scholarship?.title}}</b><span class="status">{{a.status}}</span></div><p>{{a.student?.name}} · {{a.student?.email}}</p><p>Documents: {{a.documents?.length || 0}} · Submitted {{a.createdAt|date}}</p><label>Review notes<textarea rows="2" [(ngModel)]="a._reviewNotes" [name]="'notes-'+a._id"></textarea></label><div class="actions"><button class="secondary" (click)="updateApplication(a,'under-review')">Under review</button><button class="primary" (click)="updateApplication(a,'approved')">Approve</button><button class="danger" (click)="updateApplication(a,'rejected')">Reject</button></div></article>} @empty {<p>No applications match this filter.</p>}</div>
      </section>
    } @else if (view==='users') {
      <section class="content"><small class="eyebrow">ADMIN WORKSPACE</small><h1>User administration</h1><input placeholder="Search name or email…" [(ngModel)]="userSearch" (keyup.enter)="loadUsers()"><button class="secondary" (click)="loadUsers()">Search</button><div class="stack">@for(u of users;track u._id){<article class="card"><div class="card-top"><b>{{u.name}}</b><span class="status">{{u.role}}</span></div><p>{{u.email}} · {{u.isActive?'Active':'Inactive'}}</p><div class="actions"><button class="secondary" (click)="changeRole(u,u.role==='admin'?'student':'admin')">Make {{u.role==='admin'?'student':'admin'}}</button><button class="secondary" (click)="changeUserStatus(u,!u.isActive)">{{u.isActive?'Deactivate':'Activate'}}</button><button class="danger" (click)="deleteUser(u)">Delete</button></div></article>}</div></section>
    } @else if (view==='profile') {
      <section class="content"><small class="eyebrow">ACCOUNT SETTINGS</small><h1>Your profile</h1><form class="card formgrid" (ngSubmit)="saveProfile()"><label>Name<input name="name" [(ngModel)]="profile.name" required></label><label>Email<input name="email" [ngModel]="api.user()?.email" disabled></label><label>Phone<input name="phone" [(ngModel)]="profile.phone"></label><label>State<input name="state" [(ngModel)]="profile.state"></label><label class="wide">Course<input name="course" [(ngModel)]="profile.course"></label><button class="primary">Save profile</button><p class="notice">{{message}}</p></form></section>
    }
  </main>
  <footer><b>✦ ScholarSphere</b><span>Opportunity should be within everyone's reach.</span><small>© 2026 ScholarSphere</small></footer>
  `
})
export class PageComponent implements OnInit {
  api = inject(ApiService);
  view = 'home'; busy = false; message = ''; unread = 0;
  items:any[]=[]; featured:any[]=[]; applications:any[]=[]; saved:any[]=[]; notifications:any[]=[];
  adminScholarships:any[]=[]; adminApplications:any[]=[]; users:any[]=[];
  selected:any=null; search=''; category=''; sort='deadline-asc'; reviewFilter=''; userSearch='';
  auth:any={name:'',email:'',password:''}; notes=''; files:File[]=[];
  documentsRequired='Aadhar Card, Income Certificate, Marksheet';
  scholar:any={title:'',provider:'',amount:0,totalSlots:1,description:'',category:'merit',status:'draft',applicationStartDate:'',applicationDeadline:''};
  profile:any={name:'',phone:'',state:'',education:{qualification:'',institution:'',graduationYear:null}};

  ngOnInit(){ this.loadFeatured(); const token=localStorage.getItem('ss_token'); if(token){this.api.restore().subscribe({next:r=>{this.profile={...r.user,education:{...(r.user?.education||{})}};this.loadUnread();},error:()=>localStorage.removeItem('ss_token')});}}
  go(v:string){this.view=v;this.message=''; if(v==='scholarships')this.loadScholarships(); if(v==='dashboard'||v==='applications')this.loadApplications(); if(v==='saved')this.loadSaved(); if(v==='notifications')this.loadNotifications(); if(v==='admin')this.loadAdminScholarships(); if(v==='review')this.loadAdminApplications(); if(v==='users')this.loadUsers(); if(v==='profile')this.profile={...this.api.user(),education:{...(this.api.user()?.education||{})}}; window.scrollTo({top:0,behavior:'smooth'});}
  loadFeatured(){this.api.get<any>('/scholarships',{limit:3,sort:'newest'}).subscribe({next:r=>this.featured=r.scholarships||[],error:()=>{} });}
  loadScholarships(){this.api.get<any>('/scholarships',{search:this.search,category:this.category,sort:this.sort,limit:30}).subscribe({next:r=>this.items=r.scholarships||[],error:e=>this.message=this.err(e)});}
  openScholarship(s:any){this.selected=s;this.api.get<any>('/scholarships/'+s._id).subscribe({next:r=>this.selected=r.scholarship,error:()=>{}});this.go('detail');}
  authSubmit(){this.busy=true;const req=this.view==='login'?this.api.login(this.auth.email,this.auth.password):this.api.register(this.auth);req.subscribe({next:r=>{this.busy=false;this.profile={...r.user,education:{...(r.user?.education||{})}};this.go(r.user?.role==='admin'?'admin':'dashboard');},error:e=>{this.busy=false;this.message=this.err(e);}});}
  startApply(){if(!this.api.user()){this.go('login');return;}if(this.api.user()?.role!=='student'){this.message='Only student accounts can apply.';return;}this.files=[];this.notes='';this.go('apply');}
  onFiles(e:Event){const list=(e.target as HTMLInputElement).files;this.files=list?Array.from(list).slice(0,10):[];}
  submitApplication(){if(this.files.length>10){this.message='You can upload up to 10 files.';return;}const fd=new FormData();fd.append('scholarshipId',this.selected._id);fd.append('additionalNotes',this.notes);this.files.forEach(f=>fd.append('documents',f));this.busy=true;this.api.post<any>('/applications',fd).subscribe({next:()=>{this.busy=false;this.message='Application submitted successfully.';this.go('applications');},error:e=>{this.busy=false;this.message=this.err(e);}});}
  loadApplications(){this.api.get<any>('/applications/my').subscribe({next:r=>this.applications=r.applications||[],error:e=>this.message=this.err(e)});}
  countStatus(s:string){return this.applications.filter(a=>a.status===s).length;}
  withdraw(a:any){if(!confirm('Withdraw this application?'))return;this.api.delete('/applications/'+a._id).subscribe({next:()=>this.loadApplications(),error:e=>this.message=this.err(e)});}
  toggleSave(s:any){if(!this.api.user()){this.go('login');return;}this.api.post<any>('/scholarships/'+s._id+'/save',{}).subscribe({next:r=>{this.message=r.message||'Saved status updated';if(this.view==='saved')this.loadSaved();},error:e=>this.message=this.err(e)});}
  loadSaved(){this.api.get<any>('/scholarships/saved/list').subscribe({next:r=>this.saved=r.scholarships||r.savedScholarships||[],error:e=>this.message=this.err(e)});}
  loadUnread(){this.api.get<any>('/notifications/unread-count').subscribe({next:r=>this.unread=r.unreadCount||0,error:()=>{} });}
  loadNotifications(){this.api.get<any>('/notifications').subscribe({next:r=>{this.notifications=r.notifications||[];this.unread=r.unreadCount||0;},error:e=>this.message=this.err(e)});}
  markRead(n:any){this.api.patch('/notifications/'+n._id+'/read',{}).subscribe({next:()=>this.loadNotifications(),error:e=>this.message=this.err(e)});}
  markAllRead(){this.api.patch('/notifications/read-all',{}).subscribe({next:()=>this.loadNotifications(),error:e=>this.message=this.err(e)});}
  deleteNotification(n:any){this.api.delete('/notifications/'+n._id).subscribe({next:()=>this.loadNotifications(),error:e=>this.message=this.err(e)});}
  createScholarship(){const payload={...this.scholar,documentsRequired:this.documentsRequired.split(',').map((x:string)=>x.trim()).filter(Boolean)};this.api.post('/scholarships',payload).subscribe({next:()=>{this.message='Scholarship created.';this.loadAdminScholarships();},error:e=>this.message=this.err(e)});}
  loadAdminScholarships(){this.api.get<any>('/scholarships',{limit:50}).subscribe({next:r=>this.adminScholarships=r.scholarships||[],error:e=>this.message=this.err(e)});}
  changeScholarshipStatus(s:any,status:string){this.api.patch('/scholarships/'+s._id+'/status',{status}).subscribe({next:()=>this.loadAdminScholarships(),error:e=>this.message=this.err(e)});}
  deleteScholarship(s:any){if(!confirm('Delete this scholarship?'))return;this.api.delete('/scholarships/'+s._id).subscribe({next:()=>this.loadAdminScholarships(),error:e=>this.message=this.err(e)});}
  loadAdminApplications(){this.api.get<any>('/applications',{status:this.reviewFilter,limit:100}).subscribe({next:r=>this.adminApplications=r.applications||[],error:e=>this.message=this.err(e)});}
  updateApplication(a:any,status:string){this.api.patch('/applications/'+a._id+'/status',{status,reviewNotes:a._reviewNotes||''}).subscribe({next:()=>{this.message='Application status updated.';this.loadAdminApplications();},error:e=>this.message=this.err(e)});}
  loadUsers(){this.api.get<any>('/users',{search:this.userSearch,limit:100}).subscribe({next:r=>this.users=r.users||[],error:e=>this.message=this.err(e)});}
  changeRole(u:any,role:string){this.api.put('/users/'+u._id+'/role',{role}).subscribe({next:()=>this.loadUsers(),error:e=>this.message=this.err(e)});}
  changeUserStatus(u:any,isActive:boolean){this.api.put('/users/'+u._id+'/status',{isActive}).subscribe({next:()=>this.loadUsers(),error:e=>this.message=this.err(e)});}
  deleteUser(u:any){if(!confirm('Permanently delete this user?'))return;this.api.delete('/users/'+u._id).subscribe({next:()=>this.loadUsers(),error:e=>this.message=this.err(e)});}
  saveProfile(){this.api.put('/auth/profile',this.profile).subscribe({next:r=>{this.api.user.set(r.user);this.message='Profile updated.';},error:e=>this.message=this.err(e)});}
  logout(){this.api.logout().subscribe({next:()=>this.go('home'),error:()=>{localStorage.removeItem('ss_token');this.api.user.set(null);this.go('home');}});}
  private err(e:any){return e?.error?.message||e?.message||'Request failed. Check the backend connection and try again.';}
}
