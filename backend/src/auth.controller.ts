import {
  BadRequestException,
  Body,
  Controller,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import bcrypt from 'bcryptjs';
import { createToken } from './auth';
import { DbService } from './db.service';

@Controller('auth')
export class AuthController {
  constructor(private db: DbService) {}

  @Post('register')
  async register(
    @Body() body: { username: string; password: string },
  ) {
    const username = body.username?.trim();
    const password = body.password;

    if (!username || !password) {
      throw new BadRequestException(
        'Completează utilizatorul și parola',
      );
    }

    if (password.length < 10) {
      throw new BadRequestException(
        'Parola trebuie să conțină minimum 10 caractere',
      );
    }

    if (!/[A-Z]/.test(password)) {
      throw new BadRequestException(
        'Parola trebuie să conțină cel puțin o literă mare',
      );
    }

    if (!/\d/.test(password)) {
      throw new BadRequestException(
        'Parola trebuie să conțină cel puțin o cifră',
      );
    }

    const passwordHash = await bcrypt.hash(password, 10);

    try {
      const result = await this.db.query(
        `INSERT INTO users (username, password)
         VALUES ($1, $2)
         RETURNING id, username`,
        [username, passwordHash],
      );

      const user = result.rows[0];

      return {
        token: createToken(user),
        username: user.username,
      };
    } catch {
      throw new BadRequestException(
        'Utilizatorul există deja',
      );
    }
  }

  @Throttle({
    default: {
      limit: 10,
      ttl: 600000,
    },
  })
  @Post('login')
  async login(
    @Body() body: { username: string; password: string },
  ) {
    const username = body.username?.trim();
    const password = body.password;

    if (!username || !password) {
      throw new UnauthorizedException(
        'Utilizator sau parolă greșită',
      );
    }

    const result = await this.db.query(
      `SELECT id, username, password
       FROM users
       WHERE username = $1`,
      [username],
    );

    if (result.rows.length === 0) {
      throw new UnauthorizedException(
        'Utilizator sau parolă greșită',
      );
    }

    const user = result.rows[0];

    const passwordIsValid = await bcrypt.compare(
      password,
      user.password,
    );

    if (!passwordIsValid) {
      throw new UnauthorizedException(
        'Utilizator sau parolă greșită',
      );
    }

    return {
      token: createToken({
        id: user.id,
        username: user.username,
      }),
      username: user.username,
    };
  }
}