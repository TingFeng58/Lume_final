import { inject, Injectable } from '@angular/core';
import { environment } from '../../environments/environment';
import { HttpClient } from '@angular/common/http';
import { getPaginatedResult, getPaginationHeaders } from './paginationHelper';
import { Message } from '../_models/message';
import { HubConnection, HubConnectionBuilder } from '@microsoft/signalr';
import { User } from '../_models/user';
import { BehaviorSubject, take } from 'rxjs';
import { Group } from '../_models/group';

@Injectable({
  providedIn: 'root'
})
export class MessageService {

  baseUrl = environment.apiUrl;
  hubUrl = environment.hubUrl;

  private hubConnection?: HubConnection;
  private messageThreadSource = new BehaviorSubject<Message[]>([]);
  messsageThread$ = this.messageThreadSource.asObservable();
  private http: HttpClient = inject(HttpClient);
  
  constructor() { }

  createHubConnection(user: User, otherUsername: string)
  {
    // Stop existing connection if any
    if (this.hubConnection) {
      this.stopHubConnection();
    }

    this.hubConnection = new HubConnectionBuilder()
      .withUrl(this.hubUrl + 'message?user=' + otherUsername, {
        accessTokenFactory: () => user.token
      })
      .withAutomaticReconnect()
      .build();

      this.hubConnection.start()
        .then(() => {
          console.log('SignalR connection established');
        })
        .catch(error => {
          console.error('Error starting SignalR connection:', error);
        });

      this.hubConnection.on('ReceiveMessageThread', messages => {
        this.messageThreadSource.next(messages);
      });

      this.hubConnection.on('UpdatedGroup', (group: Group) => {
        if(group.connections.some(x => x.username === otherUsername)){
          this.messsageThread$.pipe(take(1)).subscribe({
            next: messages => {
              messages.forEach(message => {
                if(!message.dateRead){
                  message.dateRead = new Date(Date.now());
                }
              })
              this.messageThreadSource.next([...messages]);
            }
          })
        }
      })

      this.hubConnection.on('NewMessage', message =>{
        this.messsageThread$.pipe(take(1)).subscribe({
          next: messages => {
            this.messageThreadSource.next([...messages, message])
          }
        })
      });
  }

  stopHubConnection(){
    if(this.hubConnection){
      this.hubConnection?.stop();
    }
  }

  getMessages(pageNumber: number, pageSize: number, container: string){
    let params = getPaginationHeaders(pageNumber, pageSize);

    params = params.append("Container", container);

    return getPaginatedResult<Message[]>(this.baseUrl + 'messages', params, this.http);
  }

  getMessageThread(username: string){
    return this.http.get<Message[]>(this.baseUrl + 'messages/thread/' + username);
  }

  async sendMessage(username: string, content: string){
    if (!this.hubConnection) {
      console.error('Hub connection not established');
      return Promise.reject('Hub connection not established');
    }
    
    // Check connection state
    if (this.hubConnection.state !== 'Connected') {
      console.warn('Hub connection not connected, state:', this.hubConnection.state);
      // Try to start connection if it's disconnected
      if (this.hubConnection.state === 'Disconnected') {
        try {
          await this.hubConnection.start();
        } catch (error) {
          console.error('Failed to restart connection:', error);
          return Promise.reject('Failed to establish connection');
        }
      } else {
        return Promise.reject('Connection not ready');
      }
    }
    
    try {
      return await this.hubConnection.invoke('SendMessage', {recipientUsername: username, content});
    } catch (error) {
      console.error('Error sending message:', error);
      throw error;
    }
  }

  deleteMessage(id: number){
    return this.http.delete(this.baseUrl + 'messages/' + id)
  }
}
