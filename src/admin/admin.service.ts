import { HttpException, HttpStatus, Injectable, ForbiddenException, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { AdminEntity } from "./admin.entity";
import { AdminDTO } from "./admin.dto";
import { CustomerEntity } from "../customer/customer.entity";
import { Dealer } from "../dealer/dealer.entity";
import { SupplierEntity } from "../supplier/supplier.entity";
import { DeliverymanEntity } from "../deliveryman/deliveryman.entity";
import { OrderEntity } from "../order/order.entity";
import { CustomerDTO } from "../customer/customer.dto";
import { DealerDTO } from "../dealer/dealer.dto";
import { SupplierDTO } from "../supplier/supplier.dto";
import { DeliverymanDTO } from "../deliveryman/deliveryman.dto";
import { MailerService } from '@nestjs-modules/mailer';
import * as bcrypt from 'bcrypt';
import { RedisService } from '../redis/redis.service';

@Injectable()
export class AdminService {

    constructor(
        @InjectRepository(AdminEntity)
        private adminRepo: Repository<AdminEntity>,
        @InjectRepository(CustomerEntity)
        private customerRepo: Repository<CustomerEntity>,
        @InjectRepository(Dealer)
        private dealerRepo: Repository<Dealer>,
        @InjectRepository(SupplierEntity)
        private supplierRepo: Repository<SupplierEntity>,
        @InjectRepository(DeliverymanEntity)
        private deliverymanRepo: Repository<DeliverymanEntity>,
        @InjectRepository(OrderEntity)
        private orderRepo: Repository<OrderEntity>,
        private mailerService: MailerService,
        private redisService: RedisService,
    ) { }

    async sendEmail(to: string, subject: string, text: string) {
        return await this.mailerService.sendMail({
            to: to,
            subject: subject,
            text: text,
        });
    }

    getAdmin(): string {
        return "Admin";
    }


    private sanitizeUser(user: any) {
        if (!user) return user;
        const { password, ...safeUser } = user;
        return safeUser;
    }

    private async invalidateUserCaches(email?: string): Promise<void> {
        const keys = [
            'users:admin:all',
            'users:all_merged',
            'customers:all',
            'dealers:all',
            'suppliers:all',
            'deliverymen:all',
        ];
        if (email) {
            const clean = email.toLowerCase().trim();
            keys.push(
                `user:email:${clean}`,
                `customer:email:${clean}`,
                `dealer:email:${clean}`,
                `supplier:email:${clean}`,
                `deliveryman:email:${clean}`,
            );
        }
        for (const key of keys) {
            try {
                await this.redisService.del(key);
            } catch {}
        }
    }

    async getAllUsers(): Promise<any[]> {
        const cacheKey = 'users:admin:all';
        try {
            const cached = await this.redisService.get(cacheKey);
            if (cached) return typeof cached === 'string' ? JSON.parse(cached) : cached;
        } catch {}

        const admins = (await this.adminRepo.find()).map((u) => this.sanitizeUser(u));
        const customers = (await this.customerRepo.find()).map((u) => this.sanitizeUser(u));
        const dealers = (await this.dealerRepo.find()).map((u) => this.sanitizeUser(u));
        const suppliers = (await this.supplierRepo.find()).map((u) => this.sanitizeUser(u));
        const deliverymen = (await this.deliverymanRepo.find()).map((u) => this.sanitizeUser(u));
        const allUsers = [...admins, ...customers, ...dealers, ...suppliers, ...deliverymen];

        try {
            await this.redisService.set(cacheKey, JSON.stringify(allUsers), 30);
        } catch {}
        return allUsers;
    }


    async getAdminByID(id: number): Promise<AdminEntity | null> {
        const admin = await this.adminRepo.findOneBy({ id });
        return this.sanitizeUser(admin);
    }

    async createAdmin(adminData: AdminDTO): Promise<AdminEntity> {
        const existing = await this.adminRepo.findOneBy({ email: adminData.email as string });
        if (existing) {
            throw new HttpException('Admin already exists', HttpStatus.CONFLICT);
        }

        const isHashed = adminData.password && /^\$2[aby]\$\d{2}\$/.test(adminData.password);
        const hashedPassword = adminData.password
            ? (isHashed ? adminData.password : await bcrypt.hash(adminData.password, 10))
            : undefined;

        const admin = this.adminRepo.create({
            ...adminData,
            password: hashedPassword,
        });
        const saved = await this.adminRepo.save(admin);
        try {
            await this.redisService.del('users:admin:all');
        } catch {}
        return this.sanitizeUser(saved);
    }


    async getByJoiningDate(date: string): Promise<any[]> {
        const allUsers = await this.getAllUsers();
        return allUsers.filter((u: any) => {
            const rawDate = u.joiningDate || u.createdAt;
            if (!rawDate) return false;
            const iso = new Date(rawDate).toISOString().slice(0, 10);
            return iso === date || String(rawDate).startsWith(date);
        });
    }

    async findByEmail(email: string): Promise<AdminEntity | null> {
        return await this.adminRepo.findOneBy({ email });
    }

    async monitorData() {
        const totalAdmins = await this.adminRepo.count();
        return {
            totalAdmins: totalAdmins,
            systemStatus: "Active",
            monitoredAt: new Date(),
        };
    }

    async deleteAdmin(id: number, loggedInEmail: string): Promise<void> {
        const loggedInAdmin = await this.findByEmail(loggedInEmail);
        if (!loggedInAdmin) {
            throw new NotFoundException('Logged in admin not found');
        }
        if (loggedInAdmin.id !== id) {
            throw new ForbiddenException("You can delete yourself but you cannot delete another admin!");
        }
        await this.adminRepo.delete(id);
    }

    async patchAdmin(id: number, loggedInEmail: string, data: Partial<AdminDTO> & { username?: string }): Promise<AdminEntity | null> {
        const loggedInAdmin = await this.findByEmail(loggedInEmail);
        if (!loggedInAdmin) {
            throw new NotFoundException('Logged in admin not found');
        }
        if (loggedInAdmin.id !== id) {
            throw new ForbiddenException("You can update yourself but you cannot update another admin!");
        }
        const updateData: any = { ...data };
        if (updateData.username && !updateData.userName) {
            updateData.userName = updateData.username;
        }
        delete updateData.username;
        if (updateData.password) {
            const isHashed = /^\$2[aby]\$\d{2}\$/.test(updateData.password);
            if (!isHashed) {
                updateData.password = await bcrypt.hash(updateData.password, 10);
            }
        }
        await this.adminRepo.update(id, updateData);
        const updated = await this.adminRepo.findOneBy({ id });
        return this.sanitizeUser(updated);
    }

    async adminCreateCustomer(data: CustomerDTO): Promise<CustomerEntity> {
        const existing = await this.customerRepo.findOneBy({ email: data.email as string });
        if (existing) {
            throw new HttpException('Customer already exists', HttpStatus.CONFLICT);
        }
        const hashedPassword = data.password ? await bcrypt.hash(data.password, 10) : undefined;
        const customer = this.customerRepo.create({
            ...data,
            username: data.userName,
            password: hashedPassword,
            title: 'Customer'
        });
        const saved = await this.customerRepo.save(customer);
        await this.invalidateUserCaches(saved.email);
        return this.sanitizeUser(saved);
    }

    async adminUpdateCustomer(id: number, data: Partial<CustomerDTO>): Promise<CustomerEntity | null> {
        const customer = await this.customerRepo.findOneBy({ id });
        if (!customer) {
            throw new NotFoundException('Customer not found');
        }
        if (data.password) {
            data.password = await bcrypt.hash(data.password, 10);
        }
        const updateData: any = { ...data };
        if (data.userName) {
            updateData.username = data.userName;
            delete updateData.userName;
        }
        await this.customerRepo.update(id, updateData);
        await this.invalidateUserCaches(customer.email);
        const updated = await this.customerRepo.findOneBy({ id });
        return this.sanitizeUser(updated);
    }

    async adminDeleteCustomer(id: number): Promise<void> {
        const customer = await this.customerRepo.findOneBy({ id });
        await this.customerRepo.delete(id);
        await this.invalidateUserCaches(customer?.email);
    }

    async adminCreateDealer(data: DealerDTO): Promise<Dealer> {
        const existing = await this.dealerRepo.findOneBy({ email: data.email as string });
        if (existing) {
            throw new HttpException('Dealer already exists', HttpStatus.CONFLICT);
        }
        const hashedPassword = data.password ? await bcrypt.hash(data.password, 10) : undefined;
        const dealer = this.dealerRepo.create({
            ...data,
            password: hashedPassword,
            title: 'Dealer'
        });
        const saved = await this.dealerRepo.save(dealer);
        await this.invalidateUserCaches(saved.email);
        return this.sanitizeUser(saved);
    }

    async adminUpdateDealer(id: number, data: Partial<DealerDTO>): Promise<Dealer | null> {
        const dealer = await this.dealerRepo.findOneBy({ id });
        if (!dealer) {
            throw new NotFoundException('Dealer not found');
        }
        if (data.password) {
            data.password = await bcrypt.hash(data.password, 10);
        }
        await this.dealerRepo.update(id, {
            ...data
        });
        await this.invalidateUserCaches(dealer.email);
        const updated = await this.dealerRepo.findOneBy({ id });
        return this.sanitizeUser(updated);
    }

    async adminDeleteDealer(id: number): Promise<void> {
        const dealer = await this.dealerRepo.findOneBy({ id });
        await this.dealerRepo.delete(id);
        await this.invalidateUserCaches(dealer?.email);
    }

    async adminCreateSupplier(data: SupplierDTO): Promise<SupplierEntity> {
        const existing = await this.supplierRepo.findOneBy({ email: data.email as string });
        if (existing) {
            throw new HttpException('Supplier already exists', HttpStatus.CONFLICT);
        }
        const hashedPassword = data.password ? await bcrypt.hash(data.password, 10) : undefined;
        const supplier = this.supplierRepo.create({
            ...data,
            password: hashedPassword,
            title: 'Supplier'
        });
        const saved = await this.supplierRepo.save(supplier);
        await this.invalidateUserCaches(saved.email);
        return this.sanitizeUser(saved);
    }

    async adminUpdateSupplier(id: number, data: Partial<SupplierDTO>): Promise<SupplierEntity | null> {
        const supplier = await this.supplierRepo.findOneBy({ id });
        if (!supplier) {
            throw new NotFoundException('Supplier not found');
        }
        if (data.password) {
            data.password = await bcrypt.hash(data.password, 10);
        }
        await this.supplierRepo.update(id, data as any);
        await this.invalidateUserCaches(supplier.email);
        const updated = await this.supplierRepo.findOneBy({ id });
        return this.sanitizeUser(updated);
    }

    async adminDeleteSupplier(id: number): Promise<void> {
        const supplier = await this.supplierRepo.findOneBy({ id });
        await this.supplierRepo.delete(id);
        await this.invalidateUserCaches(supplier?.email);
    }

    async adminCreateDeliveryman(data: DeliverymanDTO): Promise<DeliverymanEntity> {
        const existing = await this.deliverymanRepo.findOneBy({ email: data.email as string });
        if (existing) {
            throw new HttpException('Deliveryman already exists', HttpStatus.CONFLICT);
        }
        const hashedPassword = data.password ? await bcrypt.hash(data.password, 10) : undefined;
        const deliveryman = this.deliverymanRepo.create({
            ...data,
            password: hashedPassword,
            title: 'Deliveryman',
            status: 'active',
        });
        const saved = await this.deliverymanRepo.save(deliveryman);
        await this.invalidateUserCaches(saved.email);
        return this.sanitizeUser(saved);
    }

    async adminUpdateDeliveryman(id: number, data: Partial<DeliverymanDTO>): Promise<DeliverymanEntity | null> {
        const deliveryman = await this.deliverymanRepo.findOneBy({ id });
        if (!deliveryman) {
            throw new NotFoundException('Deliveryman not found');
        }
        if (data.password) {
            data.password = await bcrypt.hash(data.password, 10);
        }
        await this.deliverymanRepo.update(id, data as any);
        await this.invalidateUserCaches(deliveryman.email);
        const updated = await this.deliverymanRepo.findOneBy({ id });
        return this.sanitizeUser(updated);
    }

    async adminApproveDeliveryman(id: number): Promise<DeliverymanEntity | null> {
        const deliveryman = await this.deliverymanRepo.findOneBy({ id });
        if (!deliveryman) {
            throw new NotFoundException('Deliveryman not found');
        }
        deliveryman.status = 'active';
        await this.deliverymanRepo.save(deliveryman);
        await this.invalidateUserCaches(deliveryman.email);

        if (deliveryman.email) {
            await this.sendEmail(
                deliveryman.email,
                'Delivery Personnel Account Approved!',
                `Dear ${deliveryman.userName || 'Delivery Partner'},\n\nYour delivery personnel registration has been officially approved by our administration! You can now log into your delivery portal to accept nearby orders.\n\nBest regards,\nOil Supply & Delivery Team`
            );
        }
        return this.sanitizeUser(deliveryman);
    }

    async adminDeleteDeliveryman(id: number): Promise<void> {
        const deliveryman = await this.deliverymanRepo.findOneBy({ id });
        await this.deliverymanRepo.delete(id);
        await this.invalidateUserCaches(deliveryman?.email);
    }

    async adminUpdateOrder(id: number, data: Partial<OrderEntity>): Promise<OrderEntity | null> {
        const order = await this.orderRepo.findOneBy({ id });
        if (!order) {
            throw new NotFoundException('Order not found');
        }
        await this.orderRepo.update(id, data);
        return this.orderRepo.findOneBy({ id });
    }

    async adminDeleteOrder(id: number): Promise<void> {
        await this.orderRepo.delete(id);
    }
}