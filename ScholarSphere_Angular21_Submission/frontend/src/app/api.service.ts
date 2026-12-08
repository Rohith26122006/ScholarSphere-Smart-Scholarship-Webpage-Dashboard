import { Injectable, signal } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { tap } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class ApiService {
  user = signal<any>(null);
  constructor(private http: HttpClient) {}
  get<T>(path: string, query: Record<string, any> = {}) {
    let params = new HttpParams();
    Object.entries(query).forEach(([k,v]) => { if (v !== null && v !== undefined && v !== '') params = params.set(k, String(v)); });
    return this.http.get<T>('/api' + path, { params });
  }
  post<T>(path: string, body: any) { return this.http.post<T>('/api' + path, body); }
  put<T>(path: string, body: any) { return this.http.put<T>('/api' + path, body); }
  patch<T>(path: string, body: any) { return this.http.patch<T>('/api' + path, body); }
  delete<T>(path: string) { return this.http.delete<T>('/api' + path); }
  login(email: string, password: string) { return this.post<any>('/auth/login', {email,password}).pipe(tap(r => this.set(r))); }
  register(data: any) { return this.post<any>('/auth/register', data).pipe(tap(r => this.set(r))); }
  set(r: any) { if (r?.token) localStorage.setItem('ss_token', r.token); this.user.set(r?.user ?? null); }
  restore() { return this.get<any>('/auth/me').pipe(tap(r => this.user.set(r.user))); }
  logout() { return this.post('/auth/logout', {}).pipe(tap(() => { localStorage.removeItem('ss_token'); this.user.set(null); })); }
}
