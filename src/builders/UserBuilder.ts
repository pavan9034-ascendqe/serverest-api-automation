import { faker } from '@faker-js/faker';
import type { AdminFlag, UserPayload } from '../api/models';
import { uniqueEmail } from '../utils/random';

/** Fluent builder: `new UserBuilder().asAdmin().withPassword('x').build()` */
export class UserBuilder {
  private user: UserPayload = {
    nome: faker.person.fullName(),
    email: uniqueEmail(),
    password: faker.internet.password({ length: 12, memorable: false }),
    administrador: 'false',
  };

  asAdmin(): this {
    this.user.administrador = 'true';
    return this;
  }
  asCustomer(): this {
    this.user.administrador = 'false';
    return this;
  }
  withRole(flag: AdminFlag): this {
    this.user.administrador = flag;
    return this;
  }
  withName(nome: string): this {
    this.user.nome = nome;
    return this;
  }
  withEmail(email: string): this {
    this.user.email = email;
    return this;
  }
  withPassword(password: string): this {
    this.user.password = password;
    return this;
  }
  build(): UserPayload {
    return { ...this.user };
  }
}
